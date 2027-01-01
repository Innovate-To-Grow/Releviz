from __future__ import annotations

import uuid
from datetime import timedelta

from django.db import transaction

from apps.mail.models import EmailDeliveryJob, EmailMessageLog
from apps.mail.services.log import logger
from apps.mail.services.recovery import _final_cancellation_predecessor


def _claim_email_job(job_id, *, now) -> tuple[EmailDeliveryJob | None, uuid.UUID | None]:
    stale_before = now - timedelta(minutes=15)
    with transaction.atomic():
        job = EmailDeliveryJob.objects.select_for_update().filter(pk=job_id).first()
        if job is None or job.status in {
            EmailDeliveryJob.Status.SENT,
            EmailDeliveryJob.Status.PERMANENT_FAILURE,
            EmailDeliveryJob.Status.UNCERTAIN,
            EmailDeliveryJob.Status.CANCELED,
        }:
            return job, None
        is_stale_processing = job.status == EmailDeliveryJob.Status.PROCESSING and (
            job.locked_at is None or job.locked_at <= stale_before
        )
        if is_stale_processing and job.provider_call_started_at is not None:
            job.status = EmailDeliveryJob.Status.UNCERTAIN
            job.last_error = (
                "Worker stopped after the provider call began; delivery outcome is "
                "uncertain. Review before manually retrying."
            )
            job.reset_lock()
            job.save(
                update_fields=[
                    "status",
                    "last_error",
                    "locked_at",
                    "lock_token",
                    "updated_at",
                ]
            )
            logger.error(
                "email_delivery_outcome_uncertain",
                extra={
                    "delivery_job_id": str(job.pk),
                    "status": EmailDeliveryJob.Status.UNCERTAIN,
                },
            )
            return job, None
        if job.event_id is not None and job.message_type in {
            EmailMessageLog.MessageType.INVITATION,
            EmailMessageLog.MessageType.REMINDER,
        }:
            from apps.scheduling.models import Event

            event_status = (
                Event.objects.filter(pk=job.event_id).values_list("status", flat=True).first()
            )
            if event_status != Event.Status.ACTIVE:
                job.status = EmailDeliveryJob.Status.CANCELED
                job.last_error = "The event is no longer active."
                job.reset_lock()
                job.save(
                    update_fields=[
                        "status",
                        "last_error",
                        "locked_at",
                        "lock_token",
                        "updated_at",
                    ]
                )
                return job, None
        predecessor, has_dependency = _final_cancellation_predecessor(job)
        if has_dependency:
            if predecessor is not None and predecessor.status == EmailDeliveryJob.Status.PROCESSING:
                job.next_attempt_at = now + timedelta(seconds=5)
                job.save(update_fields=["next_attempt_at", "updated_at"])
                return job, None
            if predecessor is None or predecessor.status != EmailDeliveryJob.Status.SENT:
                job.status = EmailDeliveryJob.Status.CANCELED
                job.last_error = "The preceding calendar request was not delivered."
                job.reset_lock()
                job.save(
                    update_fields=[
                        "status",
                        "last_error",
                        "locked_at",
                        "lock_token",
                        "updated_at",
                    ]
                )
                return job, None
        if job.auth_challenge_id:
            from apps.authn.models import EmailAuthChallenge

            challenge = (
                EmailAuthChallenge.objects.filter(pk=job.auth_challenge_id)
                .values("status", "expires_at")
                .first()
            )
            if (
                challenge is None
                or challenge["status"] != EmailAuthChallenge.Status.PENDING
                or challenge["expires_at"] <= now
            ):
                if challenge and challenge["status"] == EmailAuthChallenge.Status.PENDING:
                    EmailAuthChallenge.objects.filter(pk=job.auth_challenge_id).update(
                        status=EmailAuthChallenge.Status.EXPIRED,
                        updated_at=now,
                    )
                job.status = EmailDeliveryJob.Status.CANCELED
                job.last_error = "Authentication challenge is no longer active."
                job.reset_lock()
                job.save(
                    update_fields=[
                        "status",
                        "last_error",
                        "locked_at",
                        "lock_token",
                        "updated_at",
                    ]
                )
                return job, None
        is_due = (
            job.status in {EmailDeliveryJob.Status.PENDING, EmailDeliveryJob.Status.RETRY}
            and job.next_attempt_at <= now
        )
        if not is_due and not is_stale_processing:
            return job, None
        if job.attempt_count >= job.max_attempts:
            job.status = EmailDeliveryJob.Status.PERMANENT_FAILURE
            job.last_error = job.last_error or "Maximum delivery attempts reached."
            job.reset_lock()
            job.save(
                update_fields=[
                    "status",
                    "last_error",
                    "locked_at",
                    "lock_token",
                    "updated_at",
                ]
            )
            logger.error(
                "email_delivery_failed",
                extra={
                    "delivery_job_id": str(job.pk),
                    "event_id": str(job.event_id) if job.event_id else None,
                    "member_id": str(job.member_id) if job.member_id else None,
                    "message_type": job.message_type,
                    "attempt": job.attempt_count,
                    "status": EmailDeliveryJob.Status.PERMANENT_FAILURE,
                },
            )
            return job, None
        token = job.new_lock_token()
        job.status = EmailDeliveryJob.Status.PROCESSING
        job.attempt_count += 1
        job.locked_at = now
        job.lock_token = token
        job.provider_call_started_at = None
        job.save(
            update_fields=[
                "status",
                "attempt_count",
                "locked_at",
                "lock_token",
                "provider_call_started_at",
                "updated_at",
            ]
        )
        return job, token
