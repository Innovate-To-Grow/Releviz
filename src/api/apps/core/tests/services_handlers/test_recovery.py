from datetime import timedelta
from types import SimpleNamespace
from unittest.mock import Mock, patch

from django.db import IntegrityError
from django.test import TestCase
from django.utils import timezone

from apps.core.models import BackgroundJob, DeliveryRateLimit
from apps.core.services.background_jobs import handlers, rate_limit, recovery, registry


class RecoveryTests(TestCase):
    def test_recovery_targets_cover_every_resolved_state_and_fallback(self):
        base = SimpleNamespace(
            attempts=1,
            max_attempts=2,
            can_retry_after_claim=False,
            provider_call_started_at=timezone.now(),
        )
        expected = {
            BackgroundJob.Status.SUCCEEDED: BackgroundJob.Status.SUCCEEDED,
            BackgroundJob.Status.RETRY: BackgroundJob.Status.RETRY,
            BackgroundJob.Status.FAILED: BackgroundJob.Status.FAILED,
            BackgroundJob.Status.UNCERTAIN: BackgroundJob.Status.UNCERTAIN,
            None: BackgroundJob.Status.UNCERTAIN,
        }
        for resolved, expected_status in expected.items():
            with (
                self.subTest(resolved=resolved),
                patch.object(recovery, "resolve_stale_job_state", return_value=resolved),
            ):
                self.assertEqual(recovery._recovery_target(base)[0], expected_status)

        retryable = SimpleNamespace(
            attempts=2,
            max_attempts=2,
            can_retry_after_claim=True,
            provider_call_started_at=None,
        )
        with patch.object(recovery, "resolve_stale_job_state", return_value=None):
            self.assertEqual(recovery._recovery_target(retryable)[0], BackgroundJob.Status.FAILED)

    def test_recovery_handles_empty_and_disappeared_jobs(self):
        self.assertEqual(
            recovery.recover_stale_jobs(stale_after=timedelta(minutes=1)),
            {"completed": 0, "retried": 0, "failed": 0, "uncertain": 0},
        )
        self.assertIsNone(recovery._recover_stale_job(job_id=999999, cutoff=timezone.now()))

    @patch.object(
        recovery,
        "_recover_stale_job",
        side_effect=[None, BackgroundJob.Status.RETRY],
    )
    @patch.object(recovery.BackgroundJob.objects, "filter")
    def test_recovery_counts_multiple_stale_jobs(self, filter_jobs, recover_job):
        filter_jobs.return_value.values_list.return_value = [1, 2]

        counts = recovery.recover_stale_jobs(stale_after=timedelta(minutes=1))

        self.assertEqual(counts["retried"], 1)
        self.assertEqual(recover_job.call_count, 2)

    def test_registry_unknown_and_optional_handlers(self):
        with self.assertRaises(LookupError):
            registry.get_handler("unknown.kind")
        self.assertIs(
            registry.get_handler("authn.notification_email"), handlers.send_notification_email_job
        )

        job = SimpleNamespace(kind="test.optional")
        state_handler = Mock()
        stale_resolver = Mock(return_value=BackgroundJob.Status.SUCCEEDED)
        registry._STATE_HANDLER_LOADERS[job.kind] = lambda: state_handler
        registry._STALE_RESOLVER_LOADERS[job.kind] = lambda: stale_resolver
        try:
            registry.notify_job_state(job)
            self.assertEqual(registry.resolve_stale_job_state(job), BackgroundJob.Status.SUCCEEDED)
        finally:
            registry._STATE_HANDLER_LOADERS.pop(job.kind)
            registry._STALE_RESOLVER_LOADERS.pop(job.kind)
        state_handler.assert_called_once_with(job)
        stale_resolver.assert_called_once_with(job)

    def test_rate_configuration_and_reservations_cover_boundaries(self):
        for config in (
            object(),
            SimpleNamespace(ses_max_send_rate="bad"),
            SimpleNamespace(ses_max_send_rate=float("inf")),
            SimpleNamespace(ses_max_send_rate=-1),
        ):
            self.assertEqual(rate_limit.configured_ses_rate(config), 0.0)
        self.assertEqual(
            rate_limit.configured_ses_rate(SimpleNamespace(ses_max_send_rate="2.5")), 2.5
        )
        self.assertEqual(rate_limit.reserve_delivery_slot("ses", 0), 0.0)

    @patch("apps.core.services.background_jobs.rate_limit.DeliveryRateLimit.objects")
    def test_rate_limit_recovers_from_concurrent_row_creation(self, objects):
        now = timezone.now()
        limiter = SimpleNamespace(next_available_at=now, save=Mock())
        queryset = Mock()
        queryset.get.side_effect = [DeliveryRateLimit.DoesNotExist, limiter]
        objects.select_for_update.return_value = queryset
        objects.create.side_effect = IntegrityError("concurrent insert")

        self.assertEqual(rate_limit.reserve_delivery_slot("ses", 2, now=now), 0.0)
        limiter.save.assert_called_once()

    @patch("apps.core.services.background_jobs.rate_limit.reserve_delivery_slot", return_value=0)
    @patch("apps.core.services.background_jobs.rate_limit.time.sleep")
    def test_wait_for_delivery_slot_skips_zero_delay(self, sleep, _reserve):
        self.assertEqual(rate_limit.wait_for_delivery_slot("ses", 1), 0)
        sleep.assert_not_called()

    @patch("apps.core.services.background_jobs.rate_limit.reserve_delivery_slot", return_value=0.25)
    @patch("apps.core.services.background_jobs.rate_limit.time.sleep")
    def test_wait_for_delivery_slot_sleeps_for_positive_delay(self, sleep, _reserve):
        self.assertEqual(rate_limit.wait_for_delivery_slot("ses", 1), 0.25)
        sleep.assert_called_once_with(0.25)
