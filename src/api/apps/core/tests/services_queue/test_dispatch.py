from unittest.mock import patch

from django.test import TestCase

from apps.core.models import BackgroundJob
from apps.core.services.background_jobs import (
    claim_jobs,
    enqueue_job,
    enqueue_notification_email,
    process_claimed_job,
)


class DispatchTests(TestCase):
    def test_enqueue_is_idempotent_by_kind_and_dedupe_key(self):
        first, created = enqueue_job(
            kind="test.echo",
            dedupe_key="same",
            payload={"value": 1},
        )
        second, created_again = enqueue_job(
            kind="test.echo",
            dedupe_key="same",
            payload={"value": 2},
        )

        self.assertTrue(created)
        self.assertFalse(created_again)
        self.assertEqual(first.pk, second.pk)
        self.assertEqual(second.payload, {"value": 1})

    def test_identical_notification_events_are_distinct_jobs(self):
        notification = {
            "recipient": "owner@example.com",
            "subject": "Security notice",
            "template": "notice.html",
            "context": {"account_url": "https://example.com/account"},
        }

        first, _created = enqueue_notification_email(**notification)
        second, _created = enqueue_notification_email(**notification)

        self.assertNotEqual(first.pk, second.pk)
        self.assertNotEqual(first.dedupe_key, second.dedupe_key)

    def test_claim_sets_token_attempt_and_processing_state(self):
        job, _created = enqueue_job(kind="test.echo", dedupe_key="claim", payload={})

        claimed = claim_jobs(batch_size=5)

        self.assertEqual([item.pk for item in claimed], [job.pk])
        claimed_job = claimed[0]
        self.assertEqual(claimed_job.status, BackgroundJob.Status.PROCESSING)
        self.assertEqual(claimed_job.attempts, 1)
        self.assertIsNotNone(claimed_job.claim_token)
        self.assertIsNotNone(claimed_job.claimed_at)
        self.assertEqual(claim_jobs(batch_size=5), [])

    @patch("apps.core.services.background_jobs.worker.get_handler")
    def test_successful_job_completes(self, get_handler):
        get_handler.return_value = lambda _job: None
        job, _created = enqueue_job(kind="test.echo", dedupe_key="success", payload={})
        claimed = claim_jobs()[0]

        self.assertTrue(process_claimed_job(claimed))

        job.refresh_from_db()
        self.assertEqual(job.status, BackgroundJob.Status.SUCCEEDED)
        self.assertIsNotNone(job.completed_at)
        self.assertIsNone(job.claim_token)

    def test_removed_application_jobs_fail_permanently_without_importing_legacy_apps(self):
        for kind in (
            "cms.amplify_redirects",
            "event.registration_sheet_sync",
            "event.ticket_email",
            "mail.email_recipient",
        ):
            with self.subTest(kind=kind):
                job, _created = enqueue_job(kind=kind, dedupe_key=kind, payload={})

                self.assertFalse(process_claimed_job(claim_jobs(batch_size=1)[0]))

                job.refresh_from_db()
                self.assertEqual(job.status, BackgroundJob.Status.FAILED)
                self.assertEqual(job.attempts, 1)
                self.assertIn("belongs to a removed application", job.last_error)

    @patch(
        "apps.core.services.background_jobs.worker.notify_job_state",
        side_effect=RuntimeError("mirror unavailable"),
    )
    @patch("apps.core.services.background_jobs.worker.get_handler")
    def test_state_mirror_failure_does_not_escape_job_boundary(self, get_handler, _notify):
        get_handler.return_value = lambda _job: None
        job, _created = enqueue_job(kind="test.echo", dedupe_key="mirror", payload={})

        self.assertTrue(process_claimed_job(claim_jobs()[0]))

        job.refresh_from_db()
        self.assertEqual(job.status, BackgroundJob.Status.SUCCEEDED)
