import hashlib
import json
import uuid

from django.db import transaction
from django.utils import timezone

from apps.mail.models import EmailDeliveryJob, EmailDeliveryRequest
from apps.scheduling.models import Event, FinalMeeting
from apps.scheduling.services.meeting_delivery.jobs import enqueue_final_cancellation_jobs
from apps.scheduling.services.meeting_delivery.requests import (
    ensure_final_delivery_request,
    final_cancellation_recipients,
)


@transaction.atomic
def cancel_active_final_meeting(event: Event, *, now=None) -> list[EmailDeliveryJob]:
    meeting = FinalMeeting.objects.select_for_update().filter(event=event, active=True).first()
    if meeting is None:
        return []
    previous_sequence = meeting.calendar_sequence
    prefix = f"final-confirmation:{event.event_id}:{previous_sequence}:"
    confirmation_jobs = list(
        event.email_delivery_jobs.select_for_update()
        .filter(idempotency_key__startswith=prefix)
        .order_by("recipient")
    )
    current_time = now or timezone.now()
    cancelable_ids = [
        job.pk
        for job in confirmation_jobs
        if job.status in {EmailDeliveryJob.Status.PENDING, EmailDeliveryJob.Status.RETRY}
    ]
    if cancelable_ids:
        EmailDeliveryJob.objects.filter(pk__in=cancelable_ids).update(
            status=EmailDeliveryJob.Status.CANCELED,
            last_error="The confirmed meeting was canceled before delivery.",
            locked_at=None,
            lock_token=None,
            updated_at=current_time,
        )
    processing_jobs = [
        job for job in confirmation_jobs if job.status == EmailDeliveryJob.Status.PROCESSING
    ]
    for job in processing_jobs:
        # The provider call may already be in flight. Do not retry it after this
        # attempt, and queue a CANCEL that the worker holds until it is terminal.
        job.max_attempts = max(1, job.attempt_count)
        job.updated_at = current_time
    if processing_jobs:
        EmailDeliveryJob.objects.bulk_update(processing_jobs, ["max_attempts", "updated_at"])
    # The statuses as loaded, before the cancellations above: the same ones a
    # reactivation preview counts.
    recipients = final_cancellation_recipients(confirmation_jobs)
    meeting.active = False
    meeting.canceled_at = current_time
    meeting.calendar_sequence += 1
    meeting.save(
        update_fields=[
            "active",
            "canceled_at",
            "calendar_sequence",
            "updated_at",
        ]
    )
    jobs = enqueue_final_cancellation_jobs(event, meeting, recipients)
    request_fingerprint = hashlib.sha256(
        json.dumps(
            {
                "meetingSequence": meeting.calendar_sequence,
                "recipients": recipients,
            },
            sort_keys=True,
            separators=(",", ":"),
        ).encode()
    ).hexdigest()
    request_key = uuid.uuid5(
        uuid.NAMESPACE_URL,
        f"releviz:final-cancellation:{event.event_id}:{meeting.calendar_sequence}",
    )
    ensure_final_delivery_request(
        event=event,
        requested_by=event.organizer,
        operation=EmailDeliveryRequest.Operation.FINAL_CANCELLATION,
        idempotency_key=request_key,
        request_fingerprint=request_fingerprint,
        jobs=jobs,
        created_job_count=len(jobs),
    )
    return jobs
