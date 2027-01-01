import json

from apps.scheduling.models import EventInvitation, Participant
from apps.scheduling.tests.events_lifecycle.fixtures import LifecycleApiCase
from apps.scheduling.tests.events_lifecycle.write_restrictions import assert_write_restrictions


class ResponsesTests(LifecycleApiCase):
    def test_deadline_status_and_concurrent_response_writes(self):
        participant = self.join()
        base_url = (
            f"/events/participants/update?code={self.event.code}"
            f"&participantId={self.participant.pk}"
        )
        schedule_one = [1] * 2
        schedule_zero = [0] * 2

        no_version = self.client.put(
            base_url,
            {"availabilityInperson": schedule_one},
            format="json",
        )
        self.assertEqual(no_version.status_code, 428)
        bool_version = self.client.put(
            base_url,
            {"availabilityInperson": schedule_one, "expectedVersion": True},
            format="json",
        )
        self.assertEqual(bool_version.status_code, 428)
        bad_submitted = self.client.put(
            base_url,
            {"submitted": "yes", "expectedVersion": participant["version"]},
            format="json",
        )
        self.assertEqual(bad_submitted.status_code, 400)

        submitted = self.client.put(
            base_url,
            {
                "availabilityInperson": schedule_one,
                "submitted": 1,
                "expectedVersion": participant["version"],
            },
            format="json",
        )
        self.assertEqual(submitted.status_code, 200)
        current_version = submitted.data["participant"]["version"]
        self.assertEqual(current_version, participant["version"] + 1)

        unchanged = self.client.put(
            base_url,
            {
                "availabilityInperson": schedule_one,
                "submitted": True,
                "expectedVersion": current_version,
            },
            format="json",
        )
        self.assertEqual(unchanged.status_code, 200)
        self.assertEqual(unchanged.data["participant"]["version"], current_version)

        stringified = self.client.put(
            base_url,
            {
                "availabilityInperson": json.dumps(schedule_one),
                "submitted": True,
                "expectedVersion": participant["version"],
            },
            format="json",
        )
        self.assertEqual(stringified.status_code, 400)

        stale_identical = self.client.put(
            base_url,
            {
                "availabilityInperson": schedule_one,
                "submitted": True,
                "expectedVersion": participant["version"],
            },
            format="json",
        )
        self.assertEqual(stale_identical.status_code, 200)
        self.assertEqual(stale_identical.data["participant"]["version"], current_version)

        conflict = self.client.put(
            base_url,
            {
                "availabilityInperson": schedule_zero,
                "expectedVersion": participant["version"],
            },
            format="json",
        )
        self.assertEqual(conflict.status_code, 409)
        self.assertIn("another session", conflict.data["error"])

        invitation = EventInvitation.objects.create(
            event=self.event,
            email=self.participant.email,
            member=self.participant,
            invited_by=self.organizer,
            status=EventInvitation.Status.SUBMITTED,
        )
        withdrawn = self.client.put(
            base_url,
            {
                "submitted": False,
                "expectedVersion": current_version,
            },
            format="json",
        )
        self.assertEqual(withdrawn.status_code, 200)
        invitation.refresh_from_db()
        self.assertEqual(invitation.status, EventInvitation.Status.DRAFT_SAVED)
        current_version = withdrawn.data["participant"]["version"]

        stored_participant = Participant.objects.get(event=self.event, member=self.participant)
        stored_participant.availability_inperson = "[bad"
        stored_participant.save(update_fields=["availability_inperson"])
        repaired = self.client.put(
            base_url,
            {
                "availabilityInperson": schedule_zero,
                "expectedVersion": current_version,
            },
            format="json",
        )
        self.assertEqual(repaired.status_code, 200)
        current_version = repaired.data["participant"]["version"]

        assert_write_restrictions(self, base_url, current_version, schedule_zero, schedule_one)
