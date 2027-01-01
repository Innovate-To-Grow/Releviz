import uuid
from unittest.mock import patch

from django.utils import timezone

from apps.core.services.aws.crypto import decrypt_secret
from apps.mail.models import EmailDeliveryJob, EmailMessageLog
from apps.mail.services import dispatch_email_job, enqueue_email_job
from apps.mail.services.log import _safe_log_each
from apps.mail.tests.delivery.fixtures import EmailDeliveryJobCase
from apps.scheduling.models import Event, EventInvitation


class EnqueueTests(EmailDeliveryJobCase):
    def test_message_log_failure_is_isolated_from_delivery_state(self):
        with (
            patch(
                "apps.mail.services.log._log_each",
                side_effect=RuntimeError("message log unavailable"),
            ),
            self.assertLogs("apps.mail.services", level="ERROR") as logs,
        ):
            _safe_log_each(
                recipients=["recipient@example.com"],
                subject="Subject",
                message_type=EmailMessageLog.MessageType.INVITATION,
                status=EmailMessageLog.Status.FAILED,
            )

        self.assertTrue(any("email_message_log_failed" in line for line in logs.output))

    def test_invitation_and_reminder_jobs_are_canceled_if_event_is_not_active(self):
        invitation = EventInvitation.objects.create(
            event=self.event,
            email="inactive-event@example.com",
            invited_by=self.event.organizer,
        )
        jobs = []
        for message_type in (
            EmailMessageLog.MessageType.INVITATION,
            EmailMessageLog.MessageType.REMINDER,
        ):
            job, _created = enqueue_email_job(
                idempotency_key=f"inactive-{message_type}-{uuid.uuid4()}",
                message_type=message_type,
                recipient=invitation.email,
                subject="Subject",
                body="Body",
                message_id=f"<inactive-{message_type}-{uuid.uuid4()}@releviz.local>",
                event=self.event,
                invitation=invitation,
            )
            jobs.append(job)
        self.event.status = Event.Status.CLOSED
        self.event.save(update_fields=["status", "updated_at"])

        for job in jobs:
            result = dispatch_email_job(job.pk)
            self.assertEqual(
                result,
                {"attempted": False, "status": EmailDeliveryJob.Status.CANCELED},
            )
            job.refresh_from_db()
            self.assertEqual(job.status, EmailDeliveryJob.Status.CANCELED)
            self.assertEqual(job.last_error, "The event is no longer active.")

    def test_enqueue_is_idempotent_and_preserves_stable_content(self):
        key = "same-key"
        job, created = self.enqueue(
            key=key,
            recipient=" Recipient@Example.com ",
        )
        self.assertTrue(created)
        self.assertEqual(job.recipient, "recipient@example.com")
        self.assertEqual(job.subject, "Subject Injected")
        self.assertEqual(job.attachments[0]["filename"], "meeting.ics")
        self.assertIn("pending", str(job))
        token = job.new_lock_token()
        self.assertIsInstance(token, uuid.UUID)
        job.lock_token = token
        job.locked_at = timezone.now()
        job.reset_lock()
        self.assertIsNone(job.lock_token)
        self.assertIsNone(job.locked_at)

        repeated, repeated_created = self.enqueue(
            key=key,
            recipient="recipient@example.com",
        )
        self.assertFalse(repeated_created)
        self.assertEqual(repeated.pk, job.pk)
        with self.assertRaisesMessage(ValueError, "different content"):
            self.enqueue(
                key=key,
                recipient="recipient@example.com",
                body="Changed",
            )
        with self.assertRaisesMessage(ValueError, "event or member"):
            enqueue_email_job(
                idempotency_key="ownerless",
                message_type=EmailMessageLog.MessageType.TEST,
                recipient="ownerless@example.com",
                subject="Ownerless",
                body="Body",
                message_id="<ownerless@releviz.local>",
            )
        with self.assertRaisesMessage(ValueError, "requires a recipient"):
            enqueue_email_job(
                idempotency_key="recipientless",
                message_type=EmailMessageLog.MessageType.TEST,
                recipient=" ",
                subject="Recipientless",
                body="Body",
                message_id="<recipientless@releviz.local>",
                event=self.event,
            )

        encrypted, encrypted_created = enqueue_email_job(
            idempotency_key="encrypted",
            message_type=EmailMessageLog.MessageType.LOGIN_ALERT,
            recipient="secure@example.com",
            subject="Secure",
            body="Sensitive body",
            html_body="<p>Sensitive body</p>",
            message_id="<encrypted@releviz.local>",
            member=self.event.organizer,
            encrypt_content=True,
        )
        self.assertTrue(encrypted_created)
        self.assertTrue(encrypted.content_encrypted)
        self.assertNotIn("Sensitive body", encrypted.body)
        self.assertEqual(decrypt_secret(encrypted.body), "Sensitive body")
        repeated_encrypted, repeated_encrypted_created = enqueue_email_job(
            idempotency_key="encrypted",
            message_type=EmailMessageLog.MessageType.LOGIN_ALERT,
            recipient="secure@example.com",
            subject="Secure",
            body="Sensitive body",
            html_body="<p>Sensitive body</p>",
            message_id="<encrypted@releviz.local>",
            member=self.event.organizer,
            encrypt_content=True,
        )
        self.assertFalse(repeated_encrypted_created)
        self.assertEqual(repeated_encrypted.pk, encrypted.pk)
