from io import StringIO
from unittest.mock import patch

from django.core.management import CommandError, call_command

from apps.scheduling.models import Event, EventResultSnapshot
from apps.scheduling.services.results.recompute import recompute_event_results
from apps.scheduling.tests.results_snapshots.fixtures import EventResultSnapshotCase


class DeletionsTests(EventResultSnapshotCase):
    def test_deleted_event_during_failed_calculation_is_reported_missing(self):
        def delete_and_fail(_event, *, now=None):
            Event.objects.filter(pk=self.event.pk).delete()
            raise RuntimeError("event removed")

        with patch(
            "apps.scheduling.services.results.recompute.build_event_results",
            side_effect=delete_and_fail,
        ):
            result = recompute_event_results(self.event.pk)
        self.assertEqual(result, {"attempted": True, "status": "missing", "published": False})

    def test_deleted_snapshot_during_success_or_failure_is_reported_missing(self):
        def delete_snapshot(_event, *, now=None):
            EventResultSnapshot.objects.filter(event=self.event).delete()
            return {"deleted": True}

        with patch(
            "apps.scheduling.services.results.recompute.build_event_results",
            side_effect=delete_snapshot,
        ):
            succeeded_without_snapshot = recompute_event_results(self.event.pk)
        self.assertEqual(
            succeeded_without_snapshot,
            {"attempted": True, "status": "missing", "published": False},
        )

        def delete_snapshot_and_fail(_event, *, now=None):
            EventResultSnapshot.objects.filter(event=self.event).delete()
            raise RuntimeError("snapshot removed")

        with patch(
            "apps.scheduling.services.results.recompute.build_event_results",
            side_effect=delete_snapshot_and_fail,
        ):
            failed_without_snapshot = recompute_event_results(self.event.pk)
        self.assertEqual(
            failed_without_snapshot,
            {"attempted": True, "status": "missing", "published": False},
        )

    def test_missing_event_and_command_validation(self):
        self.assertEqual(
            recompute_event_results(999999),
            {"attempted": False, "status": "missing", "published": False},
        )
        output = StringIO()
        call_command("recompute_event_results", "--event-code=SNAPSHOT", stdout=output)
        self.assertIn("attempted=1 published=1", output.getvalue())
        for arguments, message in [
            (("--limit=0",), "limit"),
            (("--poll-interval=0",), "poll-interval"),
            (("--event-code=missing",), "event not found"),
            (("--event-code=SNAPSHOT", "--watch"), "cannot be combined"),
        ]:
            with self.subTest(arguments=arguments), self.assertRaisesMessage(CommandError, message):
                call_command("recompute_event_results", *arguments)
