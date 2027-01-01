from unittest.mock import patch

from django.db import OperationalError
from django.test import TestCase
from django.utils import timezone

from apps.core.models import BackgroundJob
from apps.core.services.background_jobs import (
    PermanentJobError,
    TransientJobError,
    claim_jobs,
    enqueue_job,
    process_claimed_job,
    retry_job,
)
from apps.core.tests.services_queue.fixtures import _provider_api_error


class ProviderFailuresTests(TestCase):
    @patch("apps.core.services.background_jobs.worker.get_handler")
    def test_known_transient_failure_uses_exponential_retry(self, get_handler):
        def fail(_job):
            raise TransientJobError("temporary")

        get_handler.return_value = fail
        job, _created = enqueue_job(kind="test.echo", dedupe_key="retry", payload={})
        claimed = claim_jobs()[0]

        self.assertFalse(process_claimed_job(claimed))

        job.refresh_from_db()
        self.assertEqual(job.status, BackgroundJob.Status.RETRY)
        self.assertGreater(job.available_at, timezone.now())
        self.assertEqual(job.last_error, "temporary")

    @patch("apps.core.services.background_jobs.worker.get_handler")
    def test_transient_provider_http_statuses_retry(self, get_handler):
        for status_code in (408, 429, 500, 503, 599):
            with self.subTest(status_code=status_code):
                get_handler.return_value = lambda _job, status=status_code: (_ for _ in ()).throw(
                    _provider_api_error(status)
                )
                job, _created = enqueue_job(
                    kind="test.sheet",
                    dedupe_key=f"provider-{status_code}",
                    payload={},
                )

                self.assertFalse(process_claimed_job(claim_jobs(batch_size=1)[0]))

                job.refresh_from_db()
                self.assertEqual(job.status, BackgroundJob.Status.RETRY)

    @patch("apps.core.services.background_jobs.worker.get_handler")
    def test_permanent_provider_http_status_fails(self, get_handler):
        get_handler.return_value = lambda _job: (_ for _ in ()).throw(_provider_api_error(400))
        job, _created = enqueue_job(
            kind="test.sheet",
            dedupe_key="provider-400",
            payload={},
        )

        self.assertFalse(process_claimed_job(claim_jobs()[0]))

        job.refresh_from_db()
        self.assertEqual(job.status, BackgroundJob.Status.FAILED)

    @patch(
        "apps.core.services.background_jobs.worker.notify_job_state",
        side_effect=RuntimeError("mirror unavailable"),
    )
    @patch("apps.core.services.background_jobs.worker.get_handler")
    def test_failed_state_mirror_does_not_escape_job_boundary(self, get_handler, _notify):
        get_handler.return_value = lambda _job: (_ for _ in ()).throw(
            TransientJobError("temporary")
        )
        job, _created = enqueue_job(kind="test.echo", dedupe_key="failed-mirror", payload={})

        self.assertFalse(process_claimed_job(claim_jobs()[0]))

        job.refresh_from_db()
        self.assertEqual(job.status, BackgroundJob.Status.RETRY)

    @patch("apps.core.services.background_jobs.worker.get_handler")
    def test_provider_failure_is_uncertain_and_not_automatically_retried(self, get_handler):
        def fail(job):
            job.begin_provider_call()
            raise TimeoutError("provider timeout")

        get_handler.return_value = fail
        job, _created = enqueue_job(
            kind="test.delivery",
            dedupe_key="uncertain",
            payload={},
            can_retry_after_claim=False,
        )
        claimed = claim_jobs()[0]

        self.assertFalse(process_claimed_job(claimed))

        job.refresh_from_db()
        self.assertEqual(job.status, BackgroundJob.Status.UNCERTAIN)
        self.assertIsNotNone(job.completed_at)
        self.assertTrue(retry_job(job))
        job.refresh_from_db()
        self.assertEqual(job.status, BackgroundJob.Status.RETRY)

    @patch(
        "apps.core.services.background_jobs.registry.notify_job_state",
        side_effect=OperationalError("domain mirror unavailable"),
    )
    def test_manual_retry_rolls_back_if_domain_mirror_fails(self, _notify):
        job, _created = enqueue_job(
            kind="test.delivery",
            dedupe_key="atomic-manual-retry",
            payload={},
        )
        completed_at = timezone.now()
        BackgroundJob.objects.filter(pk=job.pk).update(
            status=BackgroundJob.Status.UNCERTAIN,
            completed_at=completed_at,
            last_error="Review delivery",
        )
        job.refresh_from_db()

        with self.assertRaisesMessage(OperationalError, "domain mirror unavailable"):
            retry_job(job)

        job.refresh_from_db()
        self.assertEqual(job.status, BackgroundJob.Status.UNCERTAIN)
        self.assertEqual(job.completed_at, completed_at)
        self.assertEqual(job.last_error, "Review delivery")
        self.assertEqual(claim_jobs(), [])

    @patch("apps.core.services.background_jobs.worker.get_handler")
    def test_definitive_transient_provider_rejection_retries_after_call_started(self, get_handler):
        def fail(job):
            job.begin_provider_call()
            raise TransientJobError("provider throttled")

        get_handler.return_value = fail
        job, _created = enqueue_job(
            kind="test.delivery",
            dedupe_key="definitive-transient",
            payload={},
            can_retry_after_claim=False,
        )

        self.assertFalse(process_claimed_job(claim_jobs()[0]))

        job.refresh_from_db()
        self.assertEqual(job.status, BackgroundJob.Status.RETRY)

    @patch("apps.core.services.background_jobs.worker.get_handler")
    def test_definitive_permanent_provider_rejection_fails_not_uncertain(self, get_handler):
        def fail(job):
            job.begin_provider_call()
            raise PermanentJobError("access denied")

        get_handler.return_value = fail
        job, _created = enqueue_job(
            kind="test.delivery",
            dedupe_key="definitive-permanent",
            payload={},
            can_retry_after_claim=False,
        )

        self.assertFalse(process_claimed_job(claim_jobs()[0]))

        job.refresh_from_db()
        self.assertEqual(job.status, BackgroundJob.Status.FAILED)
