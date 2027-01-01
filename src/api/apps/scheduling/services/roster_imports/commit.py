"""Commit a roster import preview into the event roster."""

import hashlib
import json
import uuid

from django.db import IntegrityError, transaction
from django.utils import timezone

from apps.mail.models import EmailDeliveryRequest
from apps.scheduling.models import (
    Event,
    EventResultSnapshot,
    RosterImportBatch,
    RosterImportReceipt,
)
from apps.scheduling.services.invitation_delivery.invitations import upsert_and_send_invitations
from apps.scheduling.services.invitations.errors import EventEmailRequestError
from apps.scheduling.services.roster.errors import RosterImportError
from apps.scheduling.services.roster_imports.expiry import scrub_batch
from apps.scheduling.services.roster_writes.accounts import _resolve_members
from apps.scheduling.services.roster_writes.participants import _write_roster
from apps.scheduling.services.roster_writes.rebuild import _rebuild_event_roster
from apps.scheduling.services.roster_writes.selection import _validated_selection


def _fingerprint(payload: dict) -> str:
    serialized = json.dumps(payload, sort_keys=True, separators=(",", ":"))
    return hashlib.sha256(serialized.encode("utf-8")).hexdigest()


def commit_roster_import(*, event: Event, batch_id, organizer, data):
    mode = str(data.get("mode") or "").strip().lower()
    if mode not in RosterImportReceipt.Mode.values:
        raise RosterImportError("mode must be 'merge' or 'rebuild'.")
    try:
        idempotency_key = uuid.UUID(str(data.get("idempotencyKey") or ""))
    except (TypeError, ValueError, AttributeError) as exc:
        raise RosterImportError("idempotencyKey must be a UUID.") from exc
    send_invitations = data.get("sendInvitations", True)
    if not isinstance(send_invitations, bool):
        raise RosterImportError("sendInvitations must be a boolean.")
    fingerprint = _fingerprint(
        {"batchId": str(batch_id), "mode": mode, "sendInvitations": send_invitations}
    )

    try:
        with transaction.atomic():
            event = Event.objects.select_for_update().get(pk=event.pk)
            batch = (
                RosterImportBatch.objects.select_for_update()
                .filter(pk=batch_id, event=event)
                .first()
            )
            if batch is None:
                raise RosterImportError("Participant import not found.", status_code=404)
            previous = RosterImportReceipt.objects.filter(
                event=event,
                idempotency_key=idempotency_key,
            ).first()
            if previous is not None:
                if previous.request_fingerprint != fingerprint:
                    raise RosterImportError(
                        "This idempotency key was already used for a different import.",
                        status_code=409,
                    )
                delivery_request = (
                    EmailDeliveryRequest.objects.prefetch_related("jobs")
                    .filter(
                        event=event,
                        operation=EmailDeliveryRequest.Operation.INVITATION,
                        idempotency_key=idempotency_key,
                    )
                    .first()
                )
                return (
                    previous,
                    True,
                    delivery_request,
                    delivery_request.recipient_count if delivery_request else 0,
                )

            rows, addresses = _validated_selection(event, batch, organizer, mode, data)
            batch.status = RosterImportBatch.Status.COMMITTING
            batch.save(update_fields=["status", "updated_at"])
            now = timezone.now()
            members = _resolve_members([row for row in rows if not addresses.manages(row.email)])
            if mode == RosterImportReceipt.Mode.REBUILD:
                _rebuild_event_roster(event, now)
            created_count, updated_count, invitation_emails, participant_ids = _write_roster(
                event,
                organizer,
                rows,
                members=members,
                addresses=addresses,
            )
            event.results_revision += 1
            event_update_fields = ["results_revision", "updated_at"]
            if mode == RosterImportReceipt.Mode.REBUILD:
                event_update_fields.append("version")
            event.save(update_fields=event_update_fields)
            EventResultSnapshot.objects.update_or_create(
                event=event,
                defaults={
                    "requested_revision": event.results_revision,
                    "status": EventResultSnapshot.Status.REFRESHING,
                    "last_error": "",
                },
            )
            delivery_request = None
            if not send_invitations:
                invitation_emails = []
            if invitation_emails:
                delivery_result = upsert_and_send_invitations(
                    event=event,
                    emails=invitation_emails,
                    invited_by=organizer,
                    idempotency_key=idempotency_key,
                    hydrate_result=False,
                )
                delivery_request = delivery_result["request"]
            receipt = RosterImportReceipt.objects.create(
                event=event,
                batch=batch,
                committed_by=organizer,
                idempotency_key=idempotency_key,
                request_fingerprint=fingerprint,
                mode=mode,
                imported_count=len(rows),
                created_count=created_count,
                updated_count=updated_count,
                results_revision=event.results_revision,
                committed_at=now,
            )
            scrub_batch(
                batch,
                RosterImportBatch.Status.COMMITTED,
                summary={
                    "imported": len(rows),
                    "created": created_count,
                    "updated": updated_count,
                    # Kept with the committed batch so a replay reports them too.
                    **participant_ids,
                },
            )
            return receipt, False, delivery_request, len(invitation_emails)
    except EventEmailRequestError as exc:
        raise RosterImportError(str(exc), status_code=exc.status_code) from exc
    except IntegrityError as exc:
        raise RosterImportError(
            "The participant list changed concurrently; refresh the preview and try again.",
            status_code=409,
        ) from exc
