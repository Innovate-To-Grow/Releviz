from datetime import timedelta
from unittest.mock import patch

from apps.scheduling.models import EventResultInvalidation, EventResultSnapshot
from apps.scheduling.services.ranking.recommendations import RECOMMENDATION_RULE_VERSION
from apps.scheduling.services.results.invalidation import (
    flush_event_result_invalidations,
    request_event_results_recompute,
)
from apps.scheduling.services.results.recompute import recompute_event_results
from apps.scheduling.services.results.snapshots import serialize_result_snapshot
from apps.scheduling.services.results.worker import recompute_due_event_results
from apps.scheduling.tests.results_snapshots.fixtures import EventResultSnapshotCase


class InvalidationTests(EventResultSnapshotCase):
    def test_only_an_older_rule_is_outdated(self):
        # A worker deployed ahead of the web may publish a newer rule; the
        # web never sends it back for recomputing.
        self.publish_with_basis({"status": "ready", "ruleVersion": RECOMMENDATION_RULE_VERSION + 1})
        self.assertEqual(serialize_result_snapshot(self.event)["status"], "fresh")
        self.assertEqual(recompute_event_results(self.event.pk)["attempted"], False)

        for stamp in (True, "2", None):
            with self.subTest(stamp=stamp):
                snapshot = EventResultSnapshot.objects.get(event=self.event)
                snapshot.payload = {
                    **snapshot.payload,
                    "recommendationBasis": {"ruleVersion": stamp},
                }
                snapshot.status = EventResultSnapshot.Status.FRESH
                snapshot.save(update_fields=["payload", "status", "updated_at"])
                self.assertEqual(serialize_result_snapshot(self.event)["status"], "refreshing")

    def test_payloads_without_a_ranking_and_failed_snapshots_keep_their_status(self):
        self.assertTrue(recompute_event_results(self.event.pk)["published"])
        snapshot = EventResultSnapshot.objects.get(event=self.event)
        snapshot.payload = {"eventCode": self.event.code}
        snapshot.save(update_fields=["payload", "updated_at"])
        self.assertEqual(serialize_result_snapshot(self.event)["status"], "fresh")
        self.assertEqual(
            recompute_event_results(self.event.pk),
            {"attempted": False, "status": "fresh", "published": False},
        )

        snapshot.payload = {"recommendationBasis": {"status": "ready"}}
        snapshot.status = EventResultSnapshot.Status.FAILED
        snapshot.last_error = "calculation failed"
        snapshot.save(update_fields=["payload", "status", "last_error", "updated_at"])
        failed = serialize_result_snapshot(self.event)
        self.assertEqual(failed["status"], "failed")
        self.assertEqual(failed["lastError"], "calculation failed")

    def test_newer_revision_prevents_stale_publish_and_failure_can_recover(self):
        def make_stale(_event, *, now=None):
            request_event_results_recompute(self.event.pk)
            return {"stale": True}

        with patch(
            "apps.scheduling.services.results.recompute.build_event_results",
            side_effect=make_stale,
        ):
            stale = recompute_event_results(self.event.pk)
        self.assertEqual(stale, {"attempted": True, "status": "refreshing", "published": False})
        snapshot = EventResultSnapshot.objects.get(event=self.event)
        self.assertEqual(snapshot.computed_revision, 0)
        self.assertEqual(snapshot.requested_revision, 2)

        with patch(
            "apps.scheduling.services.results.recompute.build_event_results",
            side_effect=RuntimeError("calculation failed"),
        ):
            failed = recompute_event_results(self.event.pk)
        self.assertEqual(failed["status"], "failed")
        self.assertIn("calculation failed", failed["error"])
        self.event.refresh_from_db()
        failed_payload = serialize_result_snapshot(self.event)
        self.assertEqual(failed_payload["lastError"], "calculation failed")

        skipped = recompute_due_event_results(limit=10, retry_failed=False)
        self.assertEqual(skipped["attempted"], 0)
        self.assertEqual(recompute_due_event_results(limit=10)["attempted"], 0)
        snapshot.refresh_from_db()
        recovered = recompute_due_event_results(
            limit=10,
            now=snapshot.started_at + timedelta(seconds=31),
        )
        self.assertEqual(recovered["published"], 1)

    def test_durable_invalidations_coalesce_into_one_revision_transaction(self):
        with self.captureOnCommitCallbacks(execute=True) as callbacks:
            first = request_event_results_recompute(self.event)
            second = request_event_results_recompute(self.event.pk)
        self.assertEqual(callbacks, [])
        self.event.refresh_from_db()
        self.assertEqual(self.event.results_revision, 1)
        self.assertEqual(
            EventResultInvalidation.objects.filter(
                event=self.event,
                processed_at__isnull=True,
            ).count(),
            2,
        )

        revision = flush_event_result_invalidations(self.event)
        self.assertEqual(revision, 3)
        first.refresh_from_db()
        second.refresh_from_db()
        self.assertIsNotNone(first.processed_at)
        self.assertIsNotNone(second.processed_at)
        snapshot = EventResultSnapshot.objects.get(event=self.event)
        self.assertEqual(snapshot.requested_revision, 3)
        self.assertEqual(snapshot.status, EventResultSnapshot.Status.REFRESHING)
        self.assertEqual(flush_event_result_invalidations(self.event.pk), 3)
        self.assertIsNone(flush_event_result_invalidations(999999))

        third = request_event_results_recompute(self.event)
        summary = recompute_due_event_results(limit=10)
        self.assertEqual(summary["published"], 1)
        third.refresh_from_db()
        self.assertIsNotNone(third.processed_at)
        self.event.refresh_from_db()
        self.assertEqual(self.event.results_revision, 4)
