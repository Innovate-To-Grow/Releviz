from datetime import datetime

from django.db import transaction
from django.utils import timezone

from apps.mail.models import EmailDeliveryRequest
from apps.scheduling.models import Event, FinalizationRequest, FinalMeeting
from apps.scheduling.services.finalization.replay import _existing_confirmation, _replay_finalized
from apps.scheduling.services.meeting_delivery.jobs import (
    enqueue_final_confirmation_jobs,
    final_request_fingerprint,
)
from apps.scheduling.services.meeting_delivery.requests import (
    ensure_final_delivery_request,
    stabilize_pre_final_delivery_jobs,
)

from .attendance import build_attendance_review, final_notification_recipients
from .errors import FinalizationError
from .slot_matching import normalize_final_time


@transaction.atomic
def confirm_final_meeting(
    *,
    event_code: str,
    organizer,
    expected_version: int,
    idempotency_key,
    starts_at: datetime,
    ends_at: datetime,
    channel: str,
    location: str,
    now=None,
) -> dict:
    current_time = now or timezone.now()
    event = (
        Event.objects.select_for_update()
        .select_related("organizer")
        .filter(code=event_code)
        .first()
    )
    if event is None:
        raise FinalizationError("Event not found.", status_code=404)
    if event.organizer_id != organizer.pk:
        raise FinalizationError(
            "Only the organizer can confirm a final meeting time.",
            status_code=403,
        )
    # Finalization is a barrier for in-flight response writes. Response paths
    # lock only their own participant row, so this waits for those commits and
    # then prevents a response from landing after the meeting is confirmed.
    list(event.participants.select_for_update().order_by("pk").values_list("pk", flat=True))
    stabilize_pre_final_delivery_jobs(event, now=current_time)

    normalized = normalize_final_time(
        event,
        starts_at=starts_at,
        ends_at=ends_at,
        channel=channel,
        location=location,
    )
    fingerprint = final_request_fingerprint(event, normalized)
    replay = _existing_confirmation(event, organizer, idempotency_key, fingerprint)
    if replay is not None:
        return replay
    meeting = FinalMeeting.objects.select_for_update().filter(event=event).first()
    if event.status == Event.Status.FINALIZED:
        return _replay_finalized(
            event, meeting, organizer, idempotency_key, fingerprint, normalized
        )
    if event.version != expected_version:
        raise FinalizationError(
            "The event changed in another session. Refresh and review the final time again.",
            status_code=409,
        )
    if event.status not in {Event.Status.ACTIVE, Event.Status.CLOSED}:
        raise FinalizationError(
            f"An event cannot be finalized while it is {event.status}.",
            status_code=409,
        )

    review = build_attendance_review(event, normalized)
    if meeting is None:
        meeting = FinalMeeting.objects.create(
            event=event,
            starts_at=normalized["starts_at"],
            ends_at=normalized["ends_at"],
            timezone=event.timezone,
            channel=normalized["channel"],
            location=normalized["location"],
            calendar_uid=f"final-{event.event_id}@releviz",
            calendar_sequence=0,
            attendance_snapshot=review,
            confirmed_by=organizer,
            confirmed_at=current_time,
            active=True,
        )
    else:
        meeting.starts_at = normalized["starts_at"]
        meeting.ends_at = normalized["ends_at"]
        meeting.timezone = event.timezone
        meeting.channel = normalized["channel"]
        meeting.location = normalized["location"]
        meeting.calendar_sequence += 1
        meeting.attendance_snapshot = review
        meeting.confirmed_by = organizer
        meeting.confirmed_at = current_time
        meeting.active = True
        meeting.canceled_at = None
        meeting.save(
            update_fields=[
                "starts_at",
                "ends_at",
                "timezone",
                "channel",
                "location",
                "calendar_sequence",
                "attendance_snapshot",
                "confirmed_by",
                "confirmed_at",
                "active",
                "canceled_at",
                "updated_at",
            ]
        )

    event.status = Event.Status.FINALIZED
    event.finalized_at = current_time
    event.version += 1
    event.save(update_fields=["status", "finalized_at", "version", "updated_at"])

    jobs = enqueue_final_confirmation_jobs(
        event,
        meeting,
        final_notification_recipients(event),
    )
    delivery_request = ensure_final_delivery_request(
        event=event,
        requested_by=organizer,
        operation=EmailDeliveryRequest.Operation.FINAL_CONFIRMATION,
        idempotency_key=idempotency_key,
        request_fingerprint=fingerprint,
        jobs=jobs,
        created_job_count=len(jobs),
    )
    FinalizationRequest.objects.create(
        event=event,
        final_meeting=meeting,
        idempotency_key=idempotency_key,
        request_fingerprint=fingerprint,
        meeting_sequence=meeting.calendar_sequence,
        resulting_event_version=event.version,
    )
    return {
        "event": event,
        "meeting": meeting,
        "review": review,
        "jobs": jobs,
        "deliveryRequest": delivery_request,
        "idempotent": False,
    }
