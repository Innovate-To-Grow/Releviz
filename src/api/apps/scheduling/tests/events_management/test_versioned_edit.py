from datetime import timedelta

from django.utils import timezone

from apps.scheduling.models import EventInvitation
from apps.scheduling.tests.events_management.fixtures import EventManagementApiCase


class VersionedEditTests(EventManagementApiCase):
    def test_edit_is_versioned_and_resets_responses_only_after_confirmation(self):
        self.authenticate()
        event = self.event()
        participant = self.participant(event)
        invitation = self.invitation(event)

        self.assertEqual(self.client.put("/events", {}, format="json").status_code, 400)
        self.assertEqual(
            self.client.put(
                "/events?code=UNKNOWN",
                {"expectedVersion": 1},
                format="json",
            ).status_code,
            404,
        )

        self.authenticate(self.other)
        self.assertEqual(
            self.edit(event, {"expectedVersion": event.version, "name": "No access"}).status_code,
            403,
        )
        self.authenticate()
        self.assertEqual(self.edit(event, {"name": "Missing version"}).status_code, 428)
        self.assertEqual(
            self.edit(event, {"expectedVersion": True, "name": "Boolean version"}).status_code,
            428,
        )
        self.assertEqual(
            self.edit(
                event,
                {
                    "expectedVersion": event.version,
                    "resetResponses": "yes",
                },
            ).status_code,
            400,
        )

        no_change = self.edit(event, {"expectedVersion": event.version})
        self.assertEqual(no_change.status_code, 200)
        self.assertTrue(no_change.data["idempotent"])

        renamed = self.edit(
            event,
            {
                "expectedVersion": event.version,
                "name": "Renamed event",
                "location": "Room 4",
                "participantViewPermission": "realtime",
            },
        )
        self.assertEqual(renamed.status_code, 200)
        self.assertFalse(renamed.data["idempotent"])
        self.assertEqual(renamed.data["responsesReset"], 0)
        renamed_version = renamed.data["event"]["version"]
        participant.refresh_from_db()
        self.assertTrue(participant.submitted)
        self.assertEqual(participant.availability_inperson, [1, 0])

        replay = self.edit(
            event,
            {
                "expectedVersion": event.version,
                "name": "Renamed event",
                "location": "Room 4",
                "participantViewPermission": "realtime",
            },
        )
        self.assertEqual(replay.status_code, 200)
        self.assertTrue(replay.data["idempotent"])
        self.assertEqual(replay.data["event"]["version"], renamed_version)

        stale = self.edit(
            event,
            {"expectedVersion": event.version, "name": "Stale overwrite"},
        )
        self.assertEqual(stale.status_code, 409)
        self.assertEqual(stale.data["event"]["name"], "Renamed event")

        reset_required = self.edit(
            event,
            {
                "expectedVersion": renamed_version,
                "endTime": "10:30",
            },
        )
        self.assertEqual(reset_required.status_code, 409)
        self.assertTrue(reset_required.data["requiresResponseReset"])
        self.assertEqual(reset_required.data["participantCount"], 1)

        reset = self.edit(
            event,
            {
                "expectedVersion": renamed_version,
                "endTime": "10:30",
                "resetResponses": True,
            },
        )
        self.assertEqual(reset.status_code, 200)
        self.assertEqual(reset.data["responsesReset"], 1)
        self.assertEqual(reset.data["event"]["slotCount"], 3)
        participant.refresh_from_db()
        invitation.refresh_from_db()
        # The event starts everyone Available, so a reset re-seeds with all ones.
        self.assertEqual(participant.availability_inperson, [1, 1, 1])
        self.assertEqual(participant.availability_virtual, [1, 1, 1])
        self.assertFalse(participant.submitted)
        self.assertEqual(participant.version, 2)
        self.assertEqual(invitation.status, EventInvitation.Status.JOINED)

        past_deadline = self.edit(
            event,
            {
                "expectedVersion": reset.data["event"]["version"],
                "responseDeadline": (timezone.now() - timedelta(minutes=1)).isoformat(),
            },
        )
        self.assertEqual(past_deadline.status_code, 400)
