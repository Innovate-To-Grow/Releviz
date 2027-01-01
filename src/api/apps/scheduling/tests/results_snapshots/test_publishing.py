from datetime import timedelta
from unittest.mock import patch

from apps.scheduling.models import EventResultSnapshot
from apps.scheduling.services.ranking.recommendations import RECOMMENDATION_RULE_VERSION
from apps.scheduling.services.results.invalidation import mark_event_results_dirty
from apps.scheduling.services.results.recompute import recompute_event_results
from apps.scheduling.services.results.snapshots import serialize_result_snapshot
from apps.scheduling.services.results.worker import recompute_due_event_results
from apps.scheduling.tests.results_snapshots.fixtures import EventResultSnapshotCase


class PublishingTests(EventResultSnapshotCase):
    def test_snapshot_lifecycle_dirty_coalescing_and_serialization(self):
        initial = serialize_result_snapshot(self.event)
        self.assertEqual(
            initial,
            {
                "status": "refreshing",
                "requestedRevision": 1,
                "computedRevision": 0,
                "generatedAt": None,
                "lastError": "",
                "results": None,
            },
        )

        first = recompute_event_results(self.event.pk)
        self.assertEqual(first, {"attempted": True, "status": "fresh", "published": True})
        fresh = serialize_result_snapshot(self.event)
        self.assertEqual(fresh["status"], "fresh")
        self.assertEqual(fresh["computedRevision"], 1)
        self.assertEqual(fresh["results"]["eventCode"], self.event.code)
        self.assertIsNotNone(fresh["generatedAt"])

        self.assertEqual(mark_event_results_dirty(self.event), 2)
        self.assertEqual(mark_event_results_dirty(self.event.pk), 3)
        self.assertEqual(self.event.results_revision, 2)
        self.event.refresh_from_db()
        self.assertEqual(self.event.results_revision, 3)
        refreshing = serialize_result_snapshot(self.event)
        self.assertEqual(refreshing["requestedRevision"], 3)
        self.assertEqual(refreshing["computedRevision"], 1)
        self.assertEqual(refreshing["results"]["eventCode"], self.event.code)

        summary = recompute_due_event_results(limit=10)
        self.assertEqual(summary["attempted"], 1)
        self.assertEqual(summary["published"], 1)
        self.assertEqual(recompute_due_event_results(limit=10)["attempted"], 0)
        self.assertEqual(
            recompute_event_results(self.event.pk),
            {"attempted": False, "status": "fresh", "published": False},
        )

    def test_a_ranking_from_an_older_rule_is_recomputed_at_the_same_revision(self):
        self.assertTrue(recompute_event_results(self.event.pk)["published"])
        current = serialize_result_snapshot(self.event)
        self.assertEqual(current["status"], "fresh")
        self.assertEqual(
            current["results"]["recommendationBasis"]["ruleVersion"],
            RECOMMENDATION_RULE_VERSION,
        )

        # Snapshots published before the stamp existed carry no ruleVersion.
        self.publish_with_basis({"status": "ready", "maximumRecommendations": 10})
        served = serialize_result_snapshot(self.event)
        self.assertEqual(served["status"], "refreshing")
        self.assertEqual(served["requestedRevision"], 1)
        self.assertEqual(served["computedRevision"], 1)
        self.assertNotIn("ruleVersion", served["results"]["recommendationBasis"])
        self.event.refresh_from_db()
        self.assertEqual(self.event.results_revision, 1)

        self.assertEqual(recompute_due_event_results(limit=10)["published"], 1)
        refreshed = serialize_result_snapshot(self.event)
        self.assertEqual(refreshed["status"], "fresh")
        self.assertEqual(refreshed["computedRevision"], 1)
        self.assertEqual(
            refreshed["results"]["recommendationBasis"]["ruleVersion"],
            RECOMMENDATION_RULE_VERSION,
        )
        self.assertEqual(recompute_due_event_results(limit=10)["attempted"], 0)

    def test_a_worker_never_confirms_an_outdated_ranking_as_fresh(self):
        # A worker can reach the snapshot before any read flags it.
        self.publish_with_basis({"status": "ready", "ruleVersion": RECOMMENDATION_RULE_VERSION - 1})
        republished = recompute_event_results(self.event.pk)
        self.assertEqual(republished, {"attempted": True, "status": "fresh", "published": True})
        snapshot = EventResultSnapshot.objects.get(event=self.event)
        self.assertEqual(
            snapshot.payload["recommendationBasis"]["ruleVersion"],
            RECOMMENDATION_RULE_VERSION,
        )

    def test_a_failed_recompute_for_a_newer_rule_is_retried(self):
        self.publish_with_basis({"status": "ready"})
        self.assertEqual(serialize_result_snapshot(self.event)["status"], "refreshing")
        with patch(
            "apps.scheduling.services.results.recompute.build_event_results",
            side_effect=RuntimeError("calculation failed"),
        ):
            failed = recompute_due_event_results(limit=10)
        self.assertEqual(failed["failed"], 1)
        snapshot = EventResultSnapshot.objects.get(event=self.event)
        self.assertEqual(snapshot.status, EventResultSnapshot.Status.FAILED)
        self.assertEqual(snapshot.computed_revision, self.event.results_revision)

        # Throttled like any failure, then retried at the same revision.
        self.assertEqual(recompute_due_event_results(limit=10)["attempted"], 0)
        retried = recompute_due_event_results(
            limit=10,
            now=snapshot.started_at + timedelta(seconds=31),
        )
        self.assertEqual(retried["published"], 1)
        snapshot.refresh_from_db()
        self.assertEqual(snapshot.status, EventResultSnapshot.Status.FRESH)
        self.assertEqual(
            snapshot.payload["recommendationBasis"]["ruleVersion"],
            RECOMMENDATION_RULE_VERSION,
        )
