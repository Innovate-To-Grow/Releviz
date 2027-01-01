import uuid
from datetime import timedelta
from unittest.mock import patch

from django.utils import timezone

from apps.scheduling.models import Event, EventResultSnapshot
from apps.scheduling.services.results.invalidation import (
    mark_event_results_dirty,
    request_event_results_recompute,
)
from apps.scheduling.services.results.recompute import recompute_event_results
from apps.scheduling.services.results.state import ensure_result_snapshot
from apps.scheduling.services.results.worker import recompute_due_event_results
from apps.scheduling.tests.results_snapshots.fixtures import EventResultSnapshotCase


class RecoveryTests(EventResultSnapshotCase):
    def test_due_worker_recovers_a_stale_forced_refresh_lock_at_current_revision(self):
        self.assertTrue(recompute_event_results(self.event.pk)["published"])
        snapshot = EventResultSnapshot.objects.get(event=self.event)
        now = timezone.now()
        snapshot.status = EventResultSnapshot.Status.REFRESHING
        snapshot.locked_at = now - timedelta(seconds=59)
        snapshot.lock_token = uuid.uuid4()
        snapshot.save(update_fields=["status", "locked_at", "lock_token", "updated_at"])

        active = recompute_due_event_results(limit=10, now=now)
        self.assertEqual(active["attempted"], 0)
        snapshot.locked_at = now - timedelta(seconds=61)
        snapshot.save(update_fields=["locked_at", "updated_at"])
        recovered = recompute_due_event_results(limit=10, now=now)
        self.assertEqual(recovered["skipped"], 1)
        snapshot.refresh_from_db()
        self.assertEqual(snapshot.status, EventResultSnapshot.Status.FRESH)
        self.assertIsNone(snapshot.locked_at)
        self.assertIsNone(snapshot.lock_token)

    def test_lock_recovery_and_changed_lock_token_protect_the_winner(self):
        snapshot = ensure_result_snapshot(self.event)
        snapshot.lock_token = uuid.uuid4()
        snapshot.locked_at = timezone.now()
        snapshot.save(update_fields=["lock_token", "locked_at", "updated_at"])
        self.assertEqual(
            recompute_event_results(self.event.pk),
            {"attempted": False, "status": "refreshing", "published": False},
        )

        snapshot.locked_at = timezone.now() - timedelta(seconds=61)
        snapshot.save(update_fields=["locked_at", "updated_at"])
        recovered = recompute_event_results(self.event.pk)
        self.assertTrue(recovered["published"])

        mark_event_results_dirty(self.event.pk)

        def replace_lock(_event, *, now=None):
            EventResultSnapshot.objects.filter(event=self.event).update(lock_token=uuid.uuid4())
            return {"winner": "other worker"}

        with patch(
            "apps.scheduling.services.results.recompute.build_event_results",
            side_effect=replace_lock,
        ):
            lost = recompute_event_results(self.event.pk)
        self.assertEqual(lost["attempted"], True)
        self.assertFalse(lost["published"])

    def test_reconciliation_failure_races_and_missing_event_cleanup(self):
        snapshot = ensure_result_snapshot(self.event)
        Event.objects.filter(pk=self.event.pk).update(results_revision=2)
        self.event.refresh_from_db()
        reconciled = ensure_result_snapshot(self.event)
        self.assertEqual(reconciled.requested_revision, 2)

        reconciled.computed_revision = 2
        reconciled.requested_revision = 1
        reconciled.status = "failed"
        reconciled.last_error = "old failure"
        reconciled.save(
            update_fields=[
                "computed_revision",
                "requested_revision",
                "status",
                "last_error",
                "updated_at",
            ]
        )
        corrected = recompute_event_results(self.event.pk)
        self.assertEqual(corrected["status"], "fresh")
        reconciled.refresh_from_db()
        self.assertEqual(reconciled.requested_revision, 2)
        self.assertEqual(reconciled.last_error, "")

        mark_event_results_dirty(self.event.pk)

        def replace_lock_and_fail(_event, *, now=None):
            EventResultSnapshot.objects.filter(event=self.event).update(lock_token=uuid.uuid4())
            raise RuntimeError("losing worker")

        with patch(
            "apps.scheduling.services.results.recompute.build_event_results",
            side_effect=replace_lock_and_fail,
        ):
            lost = recompute_event_results(self.event.pk)
        self.assertFalse(lost["published"])
        snapshot = EventResultSnapshot.objects.get(event=self.event)
        snapshot.locked_at = None
        snapshot.lock_token = None
        snapshot.save(update_fields=["locked_at", "lock_token", "updated_at"])

        def newer_revision_and_fail(_event, *, now=None):
            request_event_results_recompute(self.event.pk)
            raise RuntimeError("stale failure")

        with patch(
            "apps.scheduling.services.results.recompute.build_event_results",
            side_effect=newer_revision_and_fail,
        ):
            stale_failure = recompute_event_results(self.event.pk)
        self.assertEqual(stale_failure["status"], "refreshing")
        self.assertIn("stale failure", stale_failure["error"])

        def delete_during_calculation(_event, *, now=None):
            Event.objects.filter(pk=self.event.pk).delete()
            return {"deleted": True}

        with patch(
            "apps.scheduling.services.results.recompute.build_event_results",
            side_effect=delete_during_calculation,
        ):
            missing = recompute_event_results(self.event.pk)
        self.assertEqual(missing["status"], "missing")

    def test_due_summary_reports_locked_failed_and_stale_work(self):
        snapshot = ensure_result_snapshot(self.event)
        snapshot.locked_at = timezone.now()
        snapshot.lock_token = uuid.uuid4()
        snapshot.save(update_fields=["locked_at", "lock_token", "updated_at"])
        locked = recompute_due_event_results(limit=10)
        self.assertEqual(locked["skipped"], 1)

        snapshot.locked_at = None
        snapshot.lock_token = None
        snapshot.save(update_fields=["locked_at", "lock_token", "updated_at"])
        with patch(
            "apps.scheduling.services.results.recompute.build_event_results",
            side_effect=RuntimeError("due failure"),
        ):
            failed = recompute_due_event_results(limit=10)
        self.assertEqual(failed["failed"], 1)
        snapshot.refresh_from_db()
        retry_time = snapshot.started_at + timedelta(seconds=31)

        def supersede(_event, *, now=None):
            request_event_results_recompute(self.event.pk)
            return {"old": True}

        with patch(
            "apps.scheduling.services.results.recompute.build_event_results",
            side_effect=supersede,
        ):
            stale = recompute_due_event_results(limit=10, now=retry_time)
        self.assertEqual(stale["skipped"], 1)
