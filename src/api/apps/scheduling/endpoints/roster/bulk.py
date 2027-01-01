"""Bulk roster edits."""

import hashlib
import json
import uuid

from django.core.exceptions import ValidationError
from django.db import transaction
from rest_framework.response import Response

from apps.scheduling.endpoints.common.responses import PrivateAPIView
from apps.scheduling.endpoints.roster_edits.bulk import apply_bulk_updates
from apps.scheduling.models import Participant, RosterBulkUpdateReceipt
from apps.scheduling.services.roster_imports import RosterImportError
from apps.scheduling.services.roster_queries.records import roster_queryset
from apps.scheduling.services.roster_queries.selectors import bulk_selector

from .helpers import error_response, event_for_organizer, roster_write_error


class RosterBulkView(PrivateAPIView):
    def patch(self, request):
        try:
            with transaction.atomic():
                event, error = event_for_organizer(request, lock=True)
                if error:
                    return error
                write_error = roster_write_error(event)
                if write_error:
                    return write_error
                allowed_request_fields = {
                    "participantIds",
                    "group",
                    "filter",
                    "updates",
                    "idempotencyKey",
                }
                unknown_request_fields = set(request.data) - allowed_request_fields
                if unknown_request_fields:
                    raise RosterImportError(
                        f"Unknown bulk request field: {sorted(unknown_request_fields)[0]}."
                    )
                try:
                    idempotency_key = uuid.UUID(str(request.data.get("idempotencyKey") or ""))
                except (TypeError, ValueError, AttributeError) as exc:
                    raise RosterImportError("idempotencyKey must be a UUID.") from exc
                fingerprint_payload = {
                    key: request.data.get(key)
                    for key in ("participantIds", "group", "filter", "updates")
                    if key in request.data
                }
                request_fingerprint = hashlib.sha256(
                    json.dumps(
                        fingerprint_payload,
                        sort_keys=True,
                        separators=(",", ":"),
                    ).encode()
                ).hexdigest()
                previous = RosterBulkUpdateReceipt.objects.filter(
                    event=event,
                    idempotency_key=idempotency_key,
                ).first()
                if previous is not None:
                    if previous.request_fingerprint != request_fingerprint:
                        raise RosterImportError(
                            "This idempotency key was used for a different bulk update.",
                            status_code=409,
                        )
                    return Response(
                        {
                            "updatedCount": previous.updated_count,
                            "matchedCount": previous.matched_count,
                            "resultsRevision": previous.results_revision,
                            "idempotent": True,
                        }
                    )
                updates = request.data.get("updates")
                if not isinstance(updates, dict) or not updates:
                    raise RosterImportError("updates must be a non-empty object.")
                allowed_updates = {
                    "group",
                    "groupName",
                    "addGroups",
                    "removeGroups",
                    "allGroups",
                    "weight",
                    "included",
                }
                unknown = set(updates) - allowed_updates
                if unknown:
                    raise RosterImportError(f"Unknown bulk update field: {sorted(unknown)[0]}.")

                selected = bulk_selector(roster_queryset(event), request.data)
                # The group filter joins memberships, so a person can match twice.
                selected_ids = set(selected.values_list("pk", flat=True))
                participants = list(
                    Participant.objects.select_for_update()
                    .filter(event=event, pk__in=selected_ids)
                    .order_by("pk")
                )
                changed_participants, revision = apply_bulk_updates(
                    event, participants, selected_ids, updates
                )
                RosterBulkUpdateReceipt.objects.create(
                    event=event,
                    idempotency_key=idempotency_key,
                    request_fingerprint=request_fingerprint,
                    matched_count=len(participants),
                    updated_count=len(changed_participants),
                    results_revision=revision,
                )
        except (RosterImportError, ValidationError, ValueError) as exc:
            if isinstance(exc, RosterImportError):
                return error_response(exc)
            return Response({"error": "A participant id is invalid."}, status=400)
        return Response(
            {
                "updatedCount": len(changed_participants),
                "matchedCount": len(participants),
                "resultsRevision": revision,
                "idempotent": False,
            }
        )
