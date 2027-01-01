from datetime import timedelta
from unittest.mock import patch

from django.db import OperationalError
from django.test import TestCase
from django.utils import timezone

from apps.core.models import BackgroundJob
from apps.core.services.background_jobs import claim_jobs, enqueue_job, recover_stale_jobs


class RecoveryTests(TestCase):
    def test_stale_recovery_retries_safe_jobs_and_quarantines_deliveries(self):
        stale_at = timezone.now() - timedelta(hours=1)
        safe, _created = enqueue_job(
            kind="test.safe",
            dedupe_key="safe",
            payload={},
            can_retry_after_claim=True,
        )
        delivery, _created = enqueue_job(
            kind="test.delivery",
            dedupe_key="delivery",
            payload={},
            can_retry_after_claim=False,
        )
        BackgroundJob.objects.filter(pk=safe.pk).update(
            status=BackgroundJob.Status.PROCESSING,
            claimed_at=stale_at,
            claim_token=BackgroundJob.new_claim_token(),
        )
        BackgroundJob.objects.filter(pk=delivery.pk).update(
            status=BackgroundJob.Status.PROCESSING,
            claimed_at=stale_at,
            claim_token=BackgroundJob.new_claim_token(),
            provider_call_started_at=stale_at,
        )

        result = recover_stale_jobs(stale_after=timedelta(minutes=10))

        self.assertEqual(result, {"completed": 0, "retried": 1, "failed": 0, "uncertain": 1})
        safe.refresh_from_db()
        delivery.refresh_from_db()
        self.assertEqual(safe.status, BackgroundJob.Status.RETRY)
        self.assertEqual(delivery.status, BackgroundJob.Status.UNCERTAIN)

    def test_stale_recovery_fails_job_at_max_attempts(self):
        stale_at = timezone.now() - timedelta(hours=1)
        job, _created = enqueue_job(
            kind="test.safe",
            dedupe_key="exhausted-stale-job",
            payload={},
            max_attempts=1,
        )
        claimed = claim_jobs()[0]
        BackgroundJob.objects.filter(pk=claimed.pk).update(claimed_at=stale_at)

        result = recover_stale_jobs(stale_after=timedelta(minutes=10))

        job.refresh_from_db()
        self.assertEqual(result, {"completed": 0, "retried": 0, "failed": 1, "uncertain": 0})
        self.assertEqual(job.status, BackgroundJob.Status.FAILED)
        self.assertIsNotNone(job.completed_at)
        self.assertIn("Maximum attempts", job.last_error)
        self.assertEqual(claim_jobs(), [])

    def test_recovery_mirror_failure_rolls_back_one_job_without_blocking_next(self):
        stale_at = timezone.now() - timedelta(hours=1)
        broken, _created = enqueue_job(
            kind="test.safe",
            dedupe_key="broken-recovery-mirror",
            payload={},
        )
        healthy, _created = enqueue_job(
            kind="test.safe",
            dedupe_key="healthy-recovery-mirror",
            payload={},
        )
        BackgroundJob.objects.filter(pk__in=[broken.pk, healthy.pk]).update(
            status=BackgroundJob.Status.PROCESSING,
            claimed_at=stale_at,
            claim_token=BackgroundJob.new_claim_token(),
        )

        def mirror(job):
            if job.pk == broken.pk:
                raise OperationalError("mirror database unavailable")

        with patch(
            "apps.core.services.background_jobs.recovery.notify_job_state",
            side_effect=mirror,
        ):
            result = recover_stale_jobs(stale_after=timedelta(minutes=10))

        broken.refresh_from_db()
        healthy.refresh_from_db()
        self.assertEqual(result, {"completed": 0, "retried": 1, "failed": 0, "uncertain": 0})
        self.assertEqual(broken.status, BackgroundJob.Status.PROCESSING)
        self.assertIsNotNone(broken.claim_token)
        self.assertEqual(healthy.status, BackgroundJob.Status.RETRY)
        self.assertIsNone(healthy.claim_token)
