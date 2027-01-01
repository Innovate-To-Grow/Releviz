import uuid
from datetime import timedelta
from unittest.mock import patch

from django.utils import timezone

from apps.mail.models import EmailDeliveryJob
from apps.mail.services import (
    EmailDeliveryError,
    dispatch_due_email_jobs,
    retry_uncertain_email_job,
)
from apps.mail.tests.delivery.fixtures import EmailDeliveryJobCase


class BatchDispatchTests(EmailDeliveryJobCase):
    def test_due_dispatch_handles_partial_failure_and_stale_processes(self):
        sent, _ = self.enqueue(recipient="sent@example.com")
        retry, _ = self.enqueue(recipient="retry-summary@example.com", max_attempts=2)
        permanent, _ = self.enqueue(recipient="permanent-summary@example.com", max_attempts=1)
        stale, _ = self.enqueue(recipient="stale@example.com")
        unlocked, _ = self.enqueue(recipient="unlocked@example.com")
        fresh, _ = self.enqueue(recipient="fresh@example.com")
        now = timezone.now() + timedelta(seconds=1)
        stale.status = EmailDeliveryJob.Status.PROCESSING
        stale.locked_at = now - timedelta(minutes=16)
        stale.lock_token = uuid.uuid4()
        stale.save(update_fields=["status", "locked_at", "lock_token", "updated_at"])
        unlocked.status = EmailDeliveryJob.Status.PROCESSING
        unlocked.locked_at = None
        unlocked.lock_token = uuid.uuid4()
        unlocked.save(update_fields=["status", "locked_at", "lock_token", "updated_at"])
        fresh.status = EmailDeliveryJob.Status.PROCESSING
        fresh.locked_at = now
        fresh.lock_token = uuid.uuid4()
        fresh.save(update_fields=["status", "locked_at", "lock_token", "updated_at"])

        def deliver(**kwargs):
            recipient = kwargs["recipients"][0]
            if recipient == retry.recipient:
                raise EmailDeliveryError("retry")
            if recipient == permanent.recipient:
                raise EmailDeliveryError("permanent")
            return f"provider-{recipient}"

        with patch("apps.mail.services.dispatch.send_email_message", side_effect=deliver):
            summary = dispatch_due_email_jobs(limit=10, now=now)
        self.assertEqual(
            summary,
            {
                "attempted": 5,
                "sent": 3,
                "retry": 1,
                "permanentFailure": 1,
                "uncertain": 0,
                "canceled": 0,
            },
        )
        sent.refresh_from_db()
        stale.refresh_from_db()
        unlocked.refresh_from_db()
        fresh.refresh_from_db()
        self.assertEqual(sent.status, EmailDeliveryJob.Status.SENT)
        self.assertEqual(stale.status, EmailDeliveryJob.Status.SENT)
        self.assertEqual(unlocked.status, EmailDeliveryJob.Status.SENT)
        self.assertEqual(fresh.status, EmailDeliveryJob.Status.PROCESSING)

        pending, _ = self.enqueue(recipient="race@example.com")
        processing_race, _ = self.enqueue(recipient="processing-race@example.com")
        with patch(
            "apps.mail.services.workers.dispatch_email_job",
            side_effect=[
                {"attempted": False, "status": EmailDeliveryJob.Status.PENDING},
                {"attempted": True, "status": EmailDeliveryJob.Status.PROCESSING},
            ],
        ):
            empty = dispatch_due_email_jobs(limit=2, now=now)
        self.assertEqual(empty["attempted"], 1)
        self.assertEqual(empty["sent"], 0)
        self.assertTrue(EmailDeliveryJob.objects.filter(pk=pending.pk).exists())
        self.assertTrue(EmailDeliveryJob.objects.filter(pk=processing_race.pk).exists())

    def test_stale_post_provider_claim_is_uncertain_until_manual_requeue(self):
        job, _created = self.enqueue(recipient="crashed-after-provider@example.com")
        now = timezone.now()
        EmailDeliveryJob.objects.filter(pk=job.pk).update(
            status=EmailDeliveryJob.Status.PROCESSING,
            attempt_count=1,
            locked_at=now - timedelta(minutes=16),
            lock_token=uuid.uuid4(),
            provider_call_started_at=now - timedelta(minutes=16),
        )

        with patch("apps.mail.services.dispatch.send_email_message") as send:
            summary = dispatch_due_email_jobs(limit=10, now=now)

        send.assert_not_called()
        self.assertEqual(summary["attempted"], 0)
        self.assertEqual(summary["uncertain"], 1)
        job.refresh_from_db()
        self.assertEqual(job.status, EmailDeliveryJob.Status.UNCERTAIN)
        self.assertIn("outcome is uncertain", job.last_error)

        self.assertTrue(retry_uncertain_email_job(job.pk, now=now))
        self.assertFalse(retry_uncertain_email_job(job.pk, now=now))
        job.refresh_from_db()
        self.assertEqual(job.status, EmailDeliveryJob.Status.RETRY)
        self.assertIsNone(job.provider_call_started_at)
        self.assertGreaterEqual(job.max_attempts, 2)

    def test_due_dispatch_isolates_an_unhandled_job_and_continues(self):
        first, _created = self.enqueue(recipient="poisoned@example.com")
        second, _created = self.enqueue(recipient="healthy-after-poison@example.com")

        with (
            patch(
                "apps.mail.services.workers.dispatch_email_job",
                side_effect=[
                    RuntimeError("poisoned job"),
                    {"attempted": True, "status": EmailDeliveryJob.Status.SENT},
                ],
            ) as dispatch,
            self.assertLogs("apps.mail.services", level="ERROR") as logs,
        ):
            summary = dispatch_due_email_jobs(limit=2)

        self.assertEqual(dispatch.call_count, 2)
        self.assertEqual(
            summary,
            {
                "attempted": 1,
                "sent": 1,
                "retry": 0,
                "permanentFailure": 0,
                "uncertain": 0,
                "canceled": 0,
            },
        )
        self.assertTrue(any("email_delivery_job_unhandled" in line for line in logs.output))
        self.assertTrue(EmailDeliveryJob.objects.filter(pk=first.pk).exists())
        self.assertTrue(EmailDeliveryJob.objects.filter(pk=second.pk).exists())
