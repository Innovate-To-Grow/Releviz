from types import SimpleNamespace
from unittest.mock import MagicMock, Mock, PropertyMock, patch

from django.db import connection
from django.test import TestCase, override_settings

from apps.core.models import BackgroundJob, DeliveryRateLimit
from apps.core.services.background_jobs import queue
from apps.core.services.background_jobs.queue import enqueue_job
from apps.core.services.background_jobs.worker import (
    TransientJobError,
    _exception_chain,
    _is_known_transient,
    claim_jobs,
    process_claimed_job,
)


class ClaimsTests(TestCase):
    @override_settings(BACKGROUND_JOBS_ENABLED=False)
    def test_jobs_enabled_reflects_setting(self):
        self.assertFalse(queue.jobs_enabled())
        with override_settings(BACKGROUND_JOBS_ENABLED=True):
            self.assertTrue(queue.jobs_enabled())

    def test_enqueue_validates_identity_and_payload(self):
        for kwargs in (
            {"kind": "", "dedupe_key": "key", "payload": {}},
            {"kind": "kind", "dedupe_key": "", "payload": {}},
        ):
            with self.subTest(kwargs=kwargs), self.assertRaises(ValueError):
                enqueue_job(**kwargs)
        with self.assertRaises(TypeError):
            enqueue_job(kind="kind", dedupe_key="key", payload=[])

    def test_explicit_notification_dedupe_key_and_nonterminal_retry(self):
        job, _ = queue.enqueue_notification_email(
            recipient="owner@example.com",
            subject="Notice",
            template="notice.html",
            context={},
            dedupe_key="explicit",
        )
        self.assertEqual(job.dedupe_key, "explicit")
        self.assertFalse(queue.retry_job(job))

    def test_begin_provider_call_is_single_use_and_string_representations_are_stable(self):
        job, _ = enqueue_job(kind="test.delivery", dedupe_key="single-use", payload={})
        job = claim_jobs()[0]
        self.assertTrue(job.begin_provider_call())
        self.assertFalse(job.begin_provider_call())
        self.assertEqual(str(job), "test.delivery:single-use [processing]")

        limiter = DeliveryRateLimit.objects.create(provider="ses")
        self.assertEqual(str(limiter), f"ses: {limiter.next_available_at.isoformat()}")

    def test_claim_uses_select_for_update_when_database_supports_it(self):
        job = SimpleNamespace(
            status=BackgroundJob.Status.PENDING,
            claim_token=None,
            claimed_at=None,
            provider_call_started_at=None,
            attempts=0,
            last_error="old",
            new_claim_token=Mock(return_value="claim-token"),
            save=Mock(),
        )
        queryset = MagicMock()
        queryset.order_by.return_value = queryset
        queryset.select_for_update.return_value = queryset
        queryset.__getitem__.return_value = [job]
        feature_type = type(connection.features)
        with (
            patch.object(BackgroundJob.objects, "filter", return_value=queryset),
            patch.object(
                feature_type, "has_select_for_update", new_callable=PropertyMock
            ) as has_lock,
            patch.object(
                feature_type,
                "has_select_for_update_skip_locked",
                new_callable=PropertyMock,
            ) as skip_locked,
        ):
            has_lock.return_value = True
            skip_locked.return_value = False
            self.assertEqual(len(claim_jobs()), 1)
        queryset.select_for_update.assert_called_once_with(skip_locked=False)

    @patch("apps.core.services.background_jobs.worker.get_handler")
    def test_transient_failure_exhausts_max_attempts(self, get_handler):
        get_handler.return_value = lambda _job: (_ for _ in ()).throw(
            TransientJobError("still unavailable")
        )
        job, _ = enqueue_job(kind="test", dedupe_key="exhausted", payload={}, max_attempts=1)

        self.assertFalse(process_claimed_job(claim_jobs()[0]))
        job.refresh_from_db()
        self.assertEqual(job.status, BackgroundJob.Status.FAILED)

    @patch("apps.core.services.background_jobs.worker.get_handler", return_value=lambda _job: None)
    def test_completion_lost_claim_does_not_overwrite_new_state(self, _handler):
        job, _ = enqueue_job(kind="test", dedupe_key="lost-success", payload={})
        claimed = claim_jobs()[0]
        BackgroundJob.objects.filter(pk=job.pk).update(status=BackgroundJob.Status.FAILED)

        self.assertTrue(process_claimed_job(claimed))
        job.refresh_from_db()
        self.assertEqual(job.status, BackgroundJob.Status.FAILED)

    @patch("apps.core.services.background_jobs.worker.get_handler")
    def test_failure_lost_claim_does_not_overwrite_new_state(self, get_handler):
        get_handler.return_value = lambda _job: (_ for _ in ()).throw(RuntimeError("boom"))
        job, _ = enqueue_job(kind="test", dedupe_key="lost-failure", payload={})
        claimed = claim_jobs()[0]
        BackgroundJob.objects.filter(pk=job.pk).update(status=BackgroundJob.Status.SUCCEEDED)

        self.assertFalse(process_claimed_job(claimed))
        job.refresh_from_db()
        self.assertEqual(job.status, BackgroundJob.Status.SUCCEEDED)

    def test_exception_chain_stops_at_cycles_and_provider_shape_is_defensive(self):
        first = RuntimeError("first")
        second = RuntimeError("second")
        first.__cause__ = second
        second.__cause__ = first
        self.assertEqual(list(_exception_chain(first)), [first, second])

        class APIError(Exception):
            response = SimpleNamespace(status_code="503")

        self.assertFalse(_is_known_transient(APIError("bad status type")))
        self.assertFalse(_is_known_transient(RuntimeError("permanent")))
        self.assertTrue(_is_known_transient(TimeoutError("temporary")))
