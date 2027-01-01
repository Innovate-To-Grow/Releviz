from __future__ import annotations

from datetime import timedelta

from django.conf import settings
from django.db import transaction
from django.utils import timezone

from apps.core.services.aws.provider_outcomes import (
    PROVIDER_OUTCOME_PERMANENT,
    PROVIDER_OUTCOME_TRANSIENT,
    PROVIDER_OUTCOME_UNCERTAIN,
)
from apps.mail.messages.transport import EmailDeliveryError
from apps.mail.models import EmailDeliveryJob, EmailMessageLog
from apps.mail.services.claims import _claim_email_job
from apps.mail.services.log import logger
from apps.mail.services.queue import _delivery_content, _deserialize_attachments
from apps.mail.services.send import send_email_message


def _begin_email_provider_call(job_id, *, token, now) -> None:
    """Persist the no-auto-retry boundary immediately before provider I/O."""

    updated = EmailDeliveryJob.objects.filter(
        pk=job_id,
        status=EmailDeliveryJob.Status.PROCESSING,
        lock_token=token,
        provider_call_started_at__isnull=True,
    ).update(provider_call_started_at=now, updated_at=now)
    if updated != 1:
        raise EmailDeliveryError(
            "Email delivery claim was lost before provider invocation.",
            outcome=PROVIDER_OUTCOME_UNCERTAIN,
        )


def dispatch_email_job(job_id, *, now=None) -> dict:
    current_time = now or timezone.now()
    job, token = _claim_email_job(job_id, now=current_time)
    if job is None:
        return {"attempted": False, "status": "missing"}
    if token is None:
        return {"attempted": False, "status": job.status}

    try:
        body, html_body = _delivery_content(job)
        provider_message_id = send_email_message(
            subject=job.subject,
            body=body,
            html_body=html_body,
            recipients=[job.recipient],
            message_type=job.message_type,
            attachments=_deserialize_attachments(job.attachments),
            event=job.event,
            invitation=job.invitation,
            message_id=job.message_id,
            delivery_job=job,
            before_provider_call=lambda: _begin_email_provider_call(
                job.pk,
                token=token,
                now=now or timezone.now(),
            ),
        )
    except Exception as exc:  # noqa: BLE001 - isolate every durable job attempt
        completion_time = now or timezone.now()
        with transaction.atomic():
            claimed = EmailDeliveryJob.objects.select_for_update().get(pk=job.pk)
            if claimed.lock_token != token:
                return {"attempted": True, "status": claimed.status}
            claimed.last_error = str(exc)
            claimed.reset_lock()
            outcome = getattr(exc, "outcome", "")
            provider_call_started = claimed.provider_call_started_at is not None
            if outcome == PROVIDER_OUTCOME_PERMANENT:
                claimed.status = EmailDeliveryJob.Status.PERMANENT_FAILURE
            elif provider_call_started and outcome not in {PROVIDER_OUTCOME_TRANSIENT}:
                claimed.status = EmailDeliveryJob.Status.UNCERTAIN
            elif claimed.attempt_count >= claimed.max_attempts:
                claimed.status = EmailDeliveryJob.Status.PERMANENT_FAILURE
            else:
                claimed.status = EmailDeliveryJob.Status.RETRY
                claimed.next_attempt_at = completion_time + timedelta(
                    minutes=2 ** (claimed.attempt_count - 1)
                )
                claimed.provider_call_started_at = None
            claimed.save(
                update_fields=[
                    "status",
                    "next_attempt_at",
                    "last_error",
                    "locked_at",
                    "lock_token",
                    "provider_call_started_at",
                    "updated_at",
                ]
            )
        log_failure = logger.warning if isinstance(exc, EmailDeliveryError) else logger.exception
        event_name = (
            "email_delivery_outcome_uncertain"
            if claimed.status == EmailDeliveryJob.Status.UNCERTAIN
            else (
                "email_delivery_failed"
                if isinstance(exc, EmailDeliveryError)
                else "email_delivery_unexpected_failure"
            )
        )
        log_failure(
            event_name,
            extra={
                "delivery_job_id": str(job.pk),
                "event_id": str(job.event_id) if job.event_id else None,
                "member_id": str(job.member_id) if job.member_id else None,
                "message_type": job.message_type,
                "attempt": job.attempt_count,
                "status": claimed.status,
            },
        )
        return {"attempted": True, "status": claimed.status}

    completion_time = now or timezone.now()
    with transaction.atomic():
        claimed = EmailDeliveryJob.objects.select_for_update().get(pk=job.pk)
        if claimed.lock_token != token:
            return {"attempted": True, "status": claimed.status}
        claimed.status = EmailDeliveryJob.Status.SENT
        claimed.sent_at = completion_time
        claimed.provider_message_id = provider_message_id
        claimed.last_error = ""
        claimed.reset_lock()
        claimed.save(
            update_fields=[
                "status",
                "sent_at",
                "provider_message_id",
                "last_error",
                "locked_at",
                "lock_token",
                "updated_at",
            ]
        )
        if claimed.auth_challenge_id:
            from apps.authn.models import EmailAuthChallenge

            EmailAuthChallenge.objects.filter(
                pk=claimed.auth_challenge_id,
                status=EmailAuthChallenge.Status.PENDING,
            ).update(
                expires_at=completion_time + settings.AUTH_CHALLENGE_VERIFICATION_LIFETIME,
                last_sent_at=completion_time,
                updated_at=completion_time,
            )
        if claimed.invitation_id:
            from apps.scheduling.models import EventInvitation

            if claimed.message_type == EmailMessageLog.MessageType.INVITATION:
                EventInvitation.objects.filter(
                    pk=claimed.invitation_id,
                    first_sent_at__isnull=True,
                ).update(
                    first_sent_at=completion_time,
                    updated_at=completion_time,
                )
                EventInvitation.objects.filter(pk=claimed.invitation_id).update(
                    last_sent_at=completion_time,
                    updated_at=completion_time,
                )
            elif claimed.message_type == EmailMessageLog.MessageType.REMINDER:
                EventInvitation.objects.filter(pk=claimed.invitation_id).update(
                    reminder_sent_at=completion_time,
                    updated_at=completion_time,
                )
    logger.info(
        "email_delivery_sent",
        extra={
            "delivery_job_id": str(job.pk),
            "event_id": str(job.event_id) if job.event_id else None,
            "member_id": str(job.member_id) if job.member_id else None,
            "message_type": job.message_type,
            "attempt": job.attempt_count,
        },
    )
    return {"attempted": True, "status": EmailDeliveryJob.Status.SENT}
