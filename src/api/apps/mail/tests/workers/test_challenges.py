from datetime import timedelta

from django.utils import timezone

from apps.authn.models import EmailAuthChallenge
from apps.mail.models import EmailDeliveryJob, EmailMessageLog
from apps.mail.services import (
    dispatch_due_email_jobs,
    dispatch_email_job,
    email_delivery_summary,
    enqueue_email_job,
)
from apps.mail.tests.delivery.fixtures import EmailDeliveryJobCase


class ChallengesTests(EmailDeliveryJobCase):
    def test_auth_challenge_jobs_cancel_when_inactive_or_expired(self):
        inactive_challenge = EmailAuthChallenge.objects.create(
            member=self.event.organizer,
            purpose=EmailAuthChallenge.Purpose.LOGIN,
            target_email="job-organizer@example.com",
            code_hash="unused",
            expires_at=timezone.now() + timedelta(minutes=10),
        )
        inactive_job, _created = enqueue_email_job(
            idempotency_key="inactive-auth-challenge",
            message_type=EmailMessageLog.MessageType.VERIFICATION,
            recipient=inactive_challenge.target_email,
            subject="Verification code",
            body="Code",
            message_id="<inactive-auth-challenge@releviz.local>",
            member=self.event.organizer,
            auth_challenge=inactive_challenge,
        )
        inactive_challenge.status = EmailAuthChallenge.Status.CONSUMED
        inactive_challenge.save(update_fields=["status", "updated_at"])
        canceled = dispatch_email_job(inactive_job.pk)
        self.assertEqual(canceled, {"attempted": False, "status": "canceled"})
        inactive_job.refresh_from_db()
        self.assertIn("no longer active", inactive_job.last_error)
        self.assertEqual(email_delivery_summary([inactive_job])["canceled"], 1)

        expired_challenge = EmailAuthChallenge.objects.create(
            member=self.event.organizer,
            purpose=EmailAuthChallenge.Purpose.LOGIN,
            target_email="job-organizer@example.com",
            code_hash="unused",
            expires_at=timezone.now() - timedelta(seconds=1),
        )
        expired_job, _created = enqueue_email_job(
            idempotency_key="expired-auth-challenge",
            message_type=EmailMessageLog.MessageType.VERIFICATION,
            recipient=expired_challenge.target_email,
            subject="Verification code",
            body="Code",
            message_id="<expired-auth-challenge@releviz.local>",
            member=self.event.organizer,
            auth_challenge=expired_challenge,
        )
        summary = dispatch_due_email_jobs(limit=10)
        self.assertEqual(summary["canceled"], 1)
        expired_challenge.refresh_from_db()
        expired_job.refresh_from_db()
        self.assertEqual(expired_challenge.status, EmailAuthChallenge.Status.EXPIRED)
        self.assertEqual(expired_job.status, EmailDeliveryJob.Status.CANCELED)

    def test_encrypted_content_decryption_failure_is_retryable(self):
        job, _created = enqueue_email_job(
            idempotency_key="bad-encrypted-content",
            message_type=EmailMessageLog.MessageType.LOGIN_ALERT,
            recipient="secure@example.com",
            subject="Secure",
            body="Sensitive",
            message_id="<bad-encrypted-content@releviz.local>",
            member=self.event.organizer,
            encrypt_content=True,
        )
        EmailDeliveryJob.objects.filter(pk=job.pk).update(body="not-valid-ciphertext")
        result = dispatch_email_job(job.pk)
        self.assertEqual(result["status"], EmailDeliveryJob.Status.RETRY)
        job.refresh_from_db()
        self.assertIn("could not be decrypted", job.last_error)
