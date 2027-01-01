from apps.mail.models import EmailDeliveryRequest
from apps.scheduling.models import FinalizationRequest, FinalMeeting
from apps.scheduling.services.meeting_delivery.requests import (
    confirmation_jobs,
    ensure_final_delivery_request,
)

from .errors import FinalizationError


def _meeting_matches(meeting: FinalMeeting, normalized: dict) -> bool:
    return bool(
        meeting.active
        and meeting.starts_at == normalized["starts_at"]
        and meeting.ends_at == normalized["ends_at"]
        and meeting.channel == normalized["channel"]
        and meeting.location == normalized["location"]
        and meeting.timezone == meeting.event.timezone
    )


def _existing_confirmation(event, organizer, idempotency_key, fingerprint):
    previous_request = (
        FinalizationRequest.objects.select_related("final_meeting")
        .filter(event=event, idempotency_key=idempotency_key)
        .first()
    )
    if previous_request is not None:
        if previous_request.request_fingerprint != fingerprint:
            raise FinalizationError(
                "This idempotency key was already used with different final-time details.",
                status_code=409,
            )
        if previous_request.meeting_sequence != previous_request.final_meeting.calendar_sequence:
            raise FinalizationError(
                "This confirmation was superseded after the event was reopened.",
                status_code=409,
            )
        return _replay_confirmation(
            event, previous_request.final_meeting, organizer, idempotency_key, fingerprint
        )
    return None


def _replay_finalized(event, meeting, organizer, idempotency_key, fingerprint, normalized):
    if meeting is not None and _meeting_matches(meeting, normalized):
        FinalizationRequest.objects.create(
            event=event,
            final_meeting=meeting,
            idempotency_key=idempotency_key,
            request_fingerprint=fingerprint,
            meeting_sequence=meeting.calendar_sequence,
            resulting_event_version=event.version,
        )
        return _replay_confirmation(event, meeting, organizer, idempotency_key, fingerprint)
    raise FinalizationError(
        "Reopen the event before changing its confirmed meeting time.", status_code=409
    )


def _replay_confirmation(event, meeting, organizer, idempotency_key, fingerprint):
    jobs = confirmation_jobs(event, meeting.calendar_sequence)
    delivery_request = ensure_final_delivery_request(
        event=event,
        requested_by=organizer,
        operation=EmailDeliveryRequest.Operation.FINAL_CONFIRMATION,
        idempotency_key=idempotency_key,
        request_fingerprint=fingerprint,
        jobs=jobs,
        created_job_count=0,
    )
    return {
        "event": event,
        "meeting": meeting,
        "review": meeting.attendance_snapshot,
        "jobs": [],
        "deliveryRequest": delivery_request,
        "idempotent": True,
    }
