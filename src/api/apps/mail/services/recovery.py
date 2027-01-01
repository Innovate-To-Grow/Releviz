from __future__ import annotations

from django.db import transaction
from django.utils import timezone

from apps.mail.models import EmailDeliveryJob, EmailMessageLog
from apps.mail.services.log import logger


def _final_cancellation_predecessor(job: EmailDeliveryJob):
    if job.message_type != EmailMessageLog.MessageType.FINAL_CANCELLATION or job.event_id is None:
        return None, False
    parts = job.idempotency_key.split(":")
    if len(parts) != 4 or parts[0] != "final-cancellation":
        return None, False
    try:
        confirmation_sequence = int(parts[2]) - 1
    except ValueError:
        return None, False
    prefix = f"final-confirmation:{parts[1]}:{confirmation_sequence}:"
    predecessor = (
        EmailDeliveryJob.objects.filter(
            event_id=job.event_id,
            recipient=job.recipient,
            message_type=EmailMessageLog.MessageType.FINAL_CONFIRMATION,
            idempotency_key__startswith=prefix,
        )
        .order_by("-created_at")
        .first()
    )
    return predecessor, True


def email_delivery_summary(jobs) -> dict:
    statuses = {status: 0 for status in EmailDeliveryJob.Status.values}
    total = 0
    for job in jobs:
        total += 1
        statuses[job.status] += 1
    return {
        "total": total,
        "pending": statuses[EmailDeliveryJob.Status.PENDING],
        "processing": statuses[EmailDeliveryJob.Status.PROCESSING],
        "retry": statuses[EmailDeliveryJob.Status.RETRY],
        "sent": statuses[EmailDeliveryJob.Status.SENT],
        "permanentFailure": statuses[EmailDeliveryJob.Status.PERMANENT_FAILURE],
        "uncertain": statuses[EmailDeliveryJob.Status.UNCERTAIN],
        "canceled": statuses[EmailDeliveryJob.Status.CANCELED],
    }


@transaction.atomic
def retry_uncertain_email_job(job_id, *, now=None) -> bool:
    """Explicitly grant one new attempt to a quarantined delivery."""

    current_time = now or timezone.now()
    job = (
        EmailDeliveryJob.objects.select_for_update()
        .filter(pk=job_id, status=EmailDeliveryJob.Status.UNCERTAIN)
        .first()
    )
    if job is None:
        return False
    job.status = EmailDeliveryJob.Status.RETRY
    job.max_attempts = max(job.max_attempts, job.attempt_count + 1)
    job.next_attempt_at = current_time
    job.provider_call_started_at = None
    job.last_error = "Manually requeued after an uncertain provider outcome."
    job.reset_lock()
    job.save(
        update_fields=[
            "status",
            "max_attempts",
            "next_attempt_at",
            "provider_call_started_at",
            "last_error",
            "locked_at",
            "lock_token",
            "updated_at",
        ]
    )
    logger.warning(
        "email_delivery_uncertain_manually_requeued",
        extra={"delivery_job_id": str(job.pk)},
    )
    return True
