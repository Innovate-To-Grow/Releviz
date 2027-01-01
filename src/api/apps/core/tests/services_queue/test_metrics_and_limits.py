from datetime import timedelta
from types import SimpleNamespace
from unittest.mock import patch

from django.test import TestCase
from django.utils import timezone

from apps.core.models import BackgroundJob, DeliveryRateLimit
from apps.core.services.aws.provider_outcomes import (
    PROVIDER_OUTCOME_TRANSIENT,
    ProviderDeliveryError,
)
from apps.core.services.background_jobs import (
    TransientJobError,
    enqueue_job,
    reserve_delivery_slot,
    worker_metrics,
)


class MetricsAndLimitsTests(TestCase):
    def test_metrics_report_queue_and_terminal_counts(self):
        enqueue_job(kind="test.echo", dedupe_key="pending", payload={})
        failed, _created = enqueue_job(kind="test.echo", dedupe_key="failed", payload={})
        uncertain, _created = enqueue_job(
            kind="test.echo", dedupe_key="uncertain-metric", payload={}
        )
        BackgroundJob.objects.filter(pk=failed.pk).update(status=BackgroundJob.Status.FAILED)
        BackgroundJob.objects.filter(pk=uncertain.pk).update(status=BackgroundJob.Status.UNCERTAIN)

        metrics = worker_metrics()

        self.assertEqual(metrics["heartbeat"], 1)
        self.assertEqual(metrics["queue_depth"], 1)
        self.assertEqual(metrics["failed_jobs"], 1)
        self.assertEqual(metrics["uncertain_jobs"], 1)
        self.assertEqual(metrics["uncertain_email_jobs"], 0)

    def test_delivery_rate_slots_enforce_configured_global_throughput(self):
        now = timezone.now()

        first_delay = reserve_delivery_slot("ses-test", 10, now=now)
        second_delay = reserve_delivery_slot("ses-test", 10, now=now)
        third_delay = reserve_delivery_slot(
            "ses-test",
            10,
            now=now + timedelta(milliseconds=50),
        )

        self.assertEqual(first_delay, 0)
        self.assertAlmostEqual(second_delay, 0.1, places=3)
        self.assertAlmostEqual(third_delay, 0.15, places=3)

    def test_delivery_rate_uses_clock_after_database_lock_is_acquired(self):
        stale_time = timezone.now()
        current_time = stale_time + timedelta(seconds=1)
        DeliveryRateLimit.objects.create(
            provider="ses-stale-clock",
            next_available_at=stale_time + timedelta(milliseconds=100),
        )

        with patch(
            "apps.core.services.background_jobs.rate_limit.timezone.now",
            side_effect=[stale_time, current_time, current_time],
        ):
            delay = reserve_delivery_slot("ses-stale-clock", 10)

        limiter = DeliveryRateLimit.objects.get(provider="ses-stale-clock")
        self.assertEqual(delay, 0)
        self.assertEqual(
            limiter.next_available_at,
            current_time + timedelta(milliseconds=100),
        )

    @patch(
        "apps.authn.services.email.send_email.send_notification_email",
        side_effect=ProviderDeliveryError(
            "SES temporarily rejected the request.",
            outcome=PROVIDER_OUTCOME_TRANSIENT,
        ),
    )
    def test_notification_handler_preserves_definitive_transient_outcome(
        self,
        send_notification,
    ):
        from apps.core.services.background_jobs.handlers import send_notification_email_job

        job = SimpleNamespace(
            payload={
                "recipient": "owner@example.com",
                "subject": "Security notice",
                "template": "notice.html",
                "context": {},
            },
            begin_provider_call=lambda: True,
        )

        with self.assertRaises(TransientJobError):
            send_notification_email_job(job)

        self.assertTrue(send_notification.call_args.kwargs["raise_provider_errors"])
