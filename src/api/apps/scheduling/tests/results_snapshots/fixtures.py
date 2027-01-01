from django.test import TestCase

from apps.authn.tests.support.members import create_member
from apps.scheduling.models import Event, EventResultSnapshot
from apps.scheduling.services.results.recompute import recompute_event_results


class EventResultSnapshotCase(TestCase):
    def setUp(self):
        organizer = create_member("snapshot-organizer@example.com")
        self.event = Event.objects.create(
            code="SNAPSHOT",
            name="Snapshot",
            organizer=organizer,
            mode="inperson",
            start_minutes=9 * 60,
            end_minutes=10 * 60,
            slot_minutes=30,
            meeting_duration_minutes=30,
            days=[1],
        )

    def publish_with_basis(self, basis):
        """Publish the current results, then swap in another recommendation basis."""

        recompute_event_results(self.event.pk)
        snapshot = EventResultSnapshot.objects.get(event=self.event)
        self.assertEqual(snapshot.status, EventResultSnapshot.Status.FRESH)
        snapshot.payload = {**snapshot.payload, "recommendationBasis": basis}
        snapshot.save(update_fields=["payload", "updated_at"])
        return snapshot
