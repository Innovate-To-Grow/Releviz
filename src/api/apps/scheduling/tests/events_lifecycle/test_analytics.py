from apps.scheduling.models import Participant
from apps.scheduling.tests.events_lifecycle.fixtures import LifecycleApiCase


class AnalyticsTests(LifecycleApiCase):
    def test_response_analytics_timestamps_are_first_occurrence_and_idempotent(self):
        participant_payload = self.join()
        base_url = (
            f"/events/participants/update?code={self.event.code}"
            f"&participantId={self.participant.pk}"
        )

        unchanged_draft = self.client.put(
            base_url,
            {
                "submitted": False,
                "expectedVersion": participant_payload["version"],
            },
            format="json",
        )
        self.assertEqual(unchanged_draft.status_code, 200)
        participant = Participant.objects.get(event=self.event, member=self.participant)
        self.assertIsNotNone(participant.first_draft_saved_at)

        Participant.objects.filter(pk=participant.pk).update(
            submitted=True,
            first_submitted_at=None,
            last_submitted_at=None,
        )
        participant.refresh_from_db()
        unchanged_submission = self.client.put(
            base_url,
            {
                "submitted": True,
                "expectedVersion": participant.version,
            },
            format="json",
        )
        self.assertEqual(unchanged_submission.status_code, 200)
        participant.refresh_from_db()
        first_submitted_at = participant.first_submitted_at
        last_submitted_at = participant.last_submitted_at
        self.assertIsNotNone(first_submitted_at)
        self.assertEqual(first_submitted_at, last_submitted_at)

        # Everyone starts all-available, so painting one slot Busy is the real change here.
        self.assertEqual(participant.availability_inperson, [1, 1])
        changed_submission = self.client.put(
            base_url,
            {
                "availabilityInperson": [1, 0],
                "expectedVersion": participant.version,
            },
            format="json",
        )
        self.assertEqual(changed_submission.status_code, 200)
        participant.refresh_from_db()
        self.assertEqual(participant.availability_inperson, [1, 0])
        self.assertEqual(participant.first_submitted_at, first_submitted_at)
        self.assertGreaterEqual(participant.last_submitted_at, last_submitted_at)
