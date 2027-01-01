from apps.mail.models import EmailDeliveryJob, EmailDeliveryRequest, EmailMessageLog
from apps.scheduling.models import Event, FinalMeeting
from apps.scheduling.services.finalization.errors import FinalizationError


def ensure_final_delivery_request(
    *,
    event: Event,
    requested_by,
    operation: str,
    idempotency_key,
    request_fingerprint: str,
    jobs: list[EmailDeliveryJob],
    created_job_count: int,
) -> EmailDeliveryRequest:
    request_record, created = EmailDeliveryRequest.objects.get_or_create(
        event=event,
        operation=operation,
        idempotency_key=idempotency_key,
        defaults={
            "requested_by": requested_by,
            "request_fingerprint": request_fingerprint,
            "recipient_count": len(jobs),
            "created_job_count": created_job_count,
        },
    )
    if not created and request_record.request_fingerprint != request_fingerprint:
        raise FinalizationError(
            "This delivery request key was already used with different details.",
            status_code=409,
        )
    if jobs:
        request_record.jobs.add(*jobs)
    return request_record


def confirmation_jobs(event: Event, sequence: int) -> list[EmailDeliveryJob]:
    prefix = f"final-confirmation:{event.event_id}:{sequence}:"
    return list(event.email_delivery_jobs.filter(idempotency_key__startswith=prefix))


def final_cancellation_recipients(confirmation_jobs) -> list[str]:
    """Who is told a confirmed meeting is off: everyone its confirmation may have reached.

    A confirmation that was sent, or is being handed to the provider right
    now, may be in someone's calendar. One still waiting is canceled before
    it goes out instead, and one that failed never arrived.
    """

    reached = {EmailDeliveryJob.Status.SENT, EmailDeliveryJob.Status.PROCESSING}
    return sorted({job.recipient for job in confirmation_jobs if job.status in reached})


def stabilize_pre_final_delivery_jobs(event: Event, *, now) -> None:
    """Prevent an availability invite from crossing the finalization barrier."""

    jobs = list(
        event.email_delivery_jobs.select_for_update()
        .filter(
            message_type__in=[
                EmailMessageLog.MessageType.INVITATION,
                EmailMessageLog.MessageType.REMINDER,
            ]
        )
        .order_by("pk")
    )
    if any(job.status == EmailDeliveryJob.Status.PROCESSING for job in jobs):
        raise FinalizationError(
            "Wait for in-progress invitations and reminders to finish before finalizing.",
            status_code=409,
        )
    cancelable_ids = [
        job.pk
        for job in jobs
        if job.status in {EmailDeliveryJob.Status.PENDING, EmailDeliveryJob.Status.RETRY}
    ]
    if cancelable_ids:
        EmailDeliveryJob.objects.filter(pk__in=cancelable_ids).update(
            status=EmailDeliveryJob.Status.CANCELED,
            last_error="The event was finalized before this message was delivered.",
            locked_at=None,
            lock_token=None,
            updated_at=now,
        )


def final_delivery_summary(event: Event, meeting: FinalMeeting) -> dict:
    prefix = f"final-confirmation:{event.event_id}:{meeting.calendar_sequence}:"
    jobs = list(event.email_delivery_jobs.filter(idempotency_key__startswith=prefix))
    statuses = {
        status: sum(job.status == status for job in jobs)
        for status in EmailDeliveryJob.Status.values
    }
    return {
        "recipientTotal": len(jobs),
        "pending": statuses[EmailDeliveryJob.Status.PENDING],
        "processing": statuses[EmailDeliveryJob.Status.PROCESSING],
        "retry": statuses[EmailDeliveryJob.Status.RETRY],
        "sent": statuses[EmailDeliveryJob.Status.SENT],
        "permanentFailure": statuses[EmailDeliveryJob.Status.PERMANENT_FAILURE],
    }
