from django.conf import settings
from django.db import transaction

from apps.mail.models import EmailDeliveryRequest
from apps.scheduling.models import Event
from apps.scheduling.services.events.lifecycle import response_write_error
from apps.scheduling.services.invitation_delivery.invitations import upsert_and_send_invitations
from apps.scheduling.services.invitation_delivery.jobs import _request_result, security_logger
from apps.scheduling.services.invitation_delivery.selection import (
    _roster_invitation_preview,
    _roster_recipients,
)
from apps.scheduling.services.invitations.errors import EventEmailRequestError
from apps.scheduling.services.invitations.previews import no_email_preview
from apps.scheduling.services.messages.fingerprints import payload_fingerprint
from apps.scheduling.services.roster_queries.filters import apply_roster_filters
from apps.scheduling.services.roster_queries.identity import participant_identity_query
from apps.scheduling.services.roster_queries.records import roster_queryset


@transaction.atomic
def send_roster_invitations(
    *,
    event: Event,
    organizer,
    participant_ids=None,
    roster_filter=None,
    resend: bool,
    idempotency_key=None,
    preview: bool = False,
    charge_recipients=None,
) -> dict:
    """Queue invitations for the selected roster people.

    The selection is either ``participant_ids`` or ``roster_filter`` (the
    listing's filter grammar). People whose invitation was already sent are
    skipped unless ``resend`` is set; one still in flight is always skipped.
    With ``preview`` nothing is written: the result only says what a send
    would do. ``charge_recipients`` is called with the number of people about
    to be queued, before anything is, so a quota can be spent on exactly them.
    """

    event = Event.objects.select_for_update().get(pk=event.pk)
    if event.organizer_id != organizer.pk:
        raise EventEmailRequestError(
            "Only the organizer can manage invitations.",
            status_code=403,
        )
    write_error = response_write_error(event)
    if write_error:
        raise EventEmailRequestError(write_error, status_code=409)
    if (participant_ids is None) == (roster_filter is None):
        raise EventEmailRequestError("Provide participantIds or filter.")
    maximum = settings.ROSTER_IMPORT_MAX_ROWS
    too_many = f"participantIds may contain at most {maximum} entries."
    roster = roster_queryset(event)
    if participant_ids is not None:
        if len(participant_ids) > maximum:
            raise EventEmailRequestError(too_many)
        matched = roster.filter(participant_identity_query(participant_ids))
        selection = {"participantIds": sorted(str(value) for value in participant_ids)}
    else:
        matched = apply_roster_filters(roster, roster_filter)
        if matched.count() > maximum:
            raise EventEmailRequestError(too_many)
        selection = {"filter": roster_filter}
    participants = list(matched.order_by("pk"))
    requested_count = len(participants)

    if preview:
        recipients, skipped = _roster_recipients(event, participants, resend=resend)
        return {
            "preview": True,
            "requestedCount": requested_count,
            "willSend": len(recipients),
            "skipped": skipped,
            # The first email the send would queue, in the order it queues them.
            **(
                _roster_invitation_preview(event, *recipients[0])
                if recipients
                else no_email_preview()
            ),
        }

    fingerprint = payload_fingerprint(
        {"operation": "roster_invitations", **selection, "resend": bool(resend)}
    )
    previous = EmailDeliveryRequest.objects.filter(
        event=event,
        operation=EmailDeliveryRequest.Operation.INVITATION,
        idempotency_key=idempotency_key,
    ).first()
    if previous is not None:
        if previous.request_fingerprint != fingerprint:
            security_logger.warning(
                "event_email_idempotency_conflict",
                extra={
                    "event_id": str(event.pk),
                    "operation": EmailDeliveryRequest.Operation.INVITATION,
                    "requested_by": str(organizer.pk),
                },
            )
            raise EventEmailRequestError(
                "This idempotency key was already used with different invitation details.",
                status_code=409,
            )
        queued_count = previous.recipient_count
        # The people this request queued are its sends, however far their
        # email has got since; everyone else is classified as of now.
        _recipients, skipped = _roster_recipients(
            event,
            participants,
            resend=resend,
            queued_invitation_ids=set(previous.jobs.values_list("invitation_id", flat=True)),
        )
        return {
            "deliveryResult": _request_result(previous, event=event, idempotent=True),
            "requestedCount": requested_count,
            "queuedCount": queued_count,
            "skippedCount": max(requested_count - queued_count, 0),
            "willSend": queued_count,
            "skipped": skipped,
        }

    recipients, skipped = _roster_recipients(event, participants, resend=resend)
    emails = [email for _participant, email in recipients]
    if emails and charge_recipients is not None:
        charge_recipients(len(emails))

    if emails:
        delivery_result = upsert_and_send_invitations(
            event=event,
            emails=emails,
            invited_by=organizer,
            idempotency_key=idempotency_key,
            keep_existing_message=True,
            request_fingerprint=fingerprint,
        )
    else:
        request_record = EmailDeliveryRequest.objects.create(
            event=event,
            requested_by=organizer,
            operation=EmailDeliveryRequest.Operation.INVITATION,
            idempotency_key=idempotency_key,
            request_fingerprint=fingerprint,
            recipient_count=0,
            created_job_count=0,
        )
        delivery_result = _request_result(
            request_record,
            event=event,
            idempotent=False,
            hydrate=True,
        )
    queued_count = delivery_result["request"].recipient_count
    return {
        "deliveryResult": delivery_result,
        "requestedCount": requested_count,
        "queuedCount": queued_count,
        "skippedCount": requested_count - queued_count,
        "willSend": queued_count,
        "skipped": skipped,
    }
