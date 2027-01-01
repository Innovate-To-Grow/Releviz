import uuid
from datetime import timedelta
from unittest.mock import patch

from django.utils import timezone

from apps.core.services.aws.provider_outcomes import (
    PROVIDER_OUTCOME_PERMANENT,
    PROVIDER_OUTCOME_TRANSIENT,
    PROVIDER_OUTCOME_UNCERTAIN,
)
from apps.mail.models import EmailDeliveryJob
from apps.mail.services import EmailDeliveryError, dispatch_email_job
from apps.mail.services.dispatch import _begin_email_provider_call
from apps.mail.tests.delivery.fixtures import EmailDeliveryJobCase


class ProviderRetriesTests(EmailDeliveryJobCase):
    def test_confirmed_transient_retry_success_and_permanent_failure(self):
        retry_job, _ = self.enqueue(recipient="retry@example.com", max_attempts=2)
        now = timezone.now() + timedelta(seconds=1)
        with patch(
            "apps.mail.services.dispatch.send_email_message",
            side_effect=EmailDeliveryError(
                "provider unavailable before acceptance",
                outcome=PROVIDER_OUTCOME_TRANSIENT,
            ),
        ):
            first = dispatch_email_job(retry_job.pk, now=now)
        self.assertEqual(first["status"], EmailDeliveryJob.Status.RETRY)
        retry_job.refresh_from_db()
        self.assertEqual(retry_job.attempt_count, 1)
        self.assertEqual(retry_job.next_attempt_at, now + timedelta(minutes=1))
        self.assertEqual(
            dispatch_email_job(retry_job.pk, now=now),
            {"attempted": False, "status": EmailDeliveryJob.Status.RETRY},
        )

        second = dispatch_email_job(
            retry_job.pk,
            now=retry_job.next_attempt_at,
        )
        self.assertEqual(second["status"], EmailDeliveryJob.Status.SENT)
        retry_job.refresh_from_db()
        self.assertEqual(retry_job.attempt_count, 2)
        self.assertEqual(retry_job.last_error, "")

        permanent, _ = self.enqueue(recipient="permanent@example.com", max_attempts=1)
        with patch(
            "apps.mail.services.dispatch.send_email_message",
            side_effect=EmailDeliveryError("hard failure"),
        ):
            failed = dispatch_email_job(permanent.pk, now=now)
        self.assertEqual(failed["status"], EmailDeliveryJob.Status.PERMANENT_FAILURE)
        permanent.refresh_from_db()
        self.assertEqual(permanent.last_error, "hard failure")
        self.assertEqual(
            dispatch_email_job(permanent.pk),
            {
                "attempted": False,
                "status": EmailDeliveryJob.Status.PERMANENT_FAILURE,
            },
        )

        provider_rejected, _ = self.enqueue(
            recipient="provider-rejected@example.com",
            max_attempts=2,
        )
        with patch(
            "apps.mail.services.dispatch.send_email_message",
            side_effect=EmailDeliveryError(
                "provider rejected request",
                outcome=PROVIDER_OUTCOME_PERMANENT,
            ),
        ):
            rejected = dispatch_email_job(provider_rejected.pk, now=now)
        self.assertEqual(rejected["status"], EmailDeliveryJob.Status.PERMANENT_FAILURE)

    def test_provider_call_marker_rejects_a_lost_claim(self):
        job, _created = self.enqueue(recipient="lost-claim@example.com")

        with self.assertRaises(EmailDeliveryError) as raised:
            _begin_email_provider_call(
                job.pk,
                token=uuid.uuid4(),
                now=timezone.now(),
            )

        self.assertEqual(raised.exception.outcome, PROVIDER_OUTCOME_UNCERTAIN)

    def test_provider_timeout_is_quarantined_without_automatic_retry(self):
        job, _created = self.enqueue(recipient="uncertain-timeout@example.com")

        with patch(
            "apps.mail.messages.transport.EmailMultiAlternatives.send",
            side_effect=TimeoutError("response lost"),
        ):
            result = dispatch_email_job(job.pk)

        self.assertEqual(result["status"], EmailDeliveryJob.Status.UNCERTAIN)
        job.refresh_from_db()
        self.assertIsNotNone(job.provider_call_started_at)
        self.assertIsNone(job.lock_token)
        self.assertEqual(
            dispatch_email_job(job.pk),
            {"attempted": False, "status": EmailDeliveryJob.Status.UNCERTAIN},
        )

    def test_unexpected_dispatch_exception_is_persisted_and_does_not_escape(self):
        job, _created = self.enqueue(recipient="unexpected@example.com", max_attempts=2)
        now = timezone.now() + timedelta(seconds=1)

        with (
            patch(
                "apps.mail.services.dispatch.send_email_message",
                side_effect=RuntimeError("unexpected provider failure"),
            ),
            self.assertLogs("apps.mail.services", level="ERROR") as logs,
        ):
            result = dispatch_email_job(job.pk, now=now)

        self.assertEqual(result, {"attempted": True, "status": EmailDeliveryJob.Status.RETRY})
        job.refresh_from_db()
        self.assertEqual(job.status, EmailDeliveryJob.Status.RETRY)
        self.assertEqual(job.attempt_count, 1)
        self.assertEqual(job.next_attempt_at, now + timedelta(minutes=1))
        self.assertEqual(job.last_error, "unexpected provider failure")
        self.assertIsNone(job.lock_token)
        self.assertIsNone(job.locked_at)
        self.assertTrue(any("email_delivery_unexpected_failure" in line for line in logs.output))

    def test_lock_token_change_prevents_stale_worker_from_finishing(self):
        success_job, _ = self.enqueue(recipient="success-lock@example.com")

        def change_success_lock(**_kwargs):
            EmailDeliveryJob.objects.filter(pk=success_job.pk).update(lock_token=uuid.uuid4())
            return "provider-id"

        with patch(
            "apps.mail.services.dispatch.send_email_message",
            side_effect=change_success_lock,
        ):
            success = dispatch_email_job(success_job.pk)
        self.assertEqual(success["status"], EmailDeliveryJob.Status.PROCESSING)

        failure_job, _ = self.enqueue(recipient="failure-lock@example.com")

        def change_failure_lock(**_kwargs):
            EmailDeliveryJob.objects.filter(pk=failure_job.pk).update(lock_token=uuid.uuid4())
            raise EmailDeliveryError("late worker")

        with patch(
            "apps.mail.services.dispatch.send_email_message",
            side_effect=change_failure_lock,
        ):
            failure = dispatch_email_job(failure_job.pk)
        self.assertEqual(failure["status"], EmailDeliveryJob.Status.PROCESSING)
