from datetime import timedelta

from django.test import override_settings
from django.utils import timezone

from apps.authn.tests.support.members import create_member
from apps.scheduling.models import Event, EventInvitation, Participant, ScheduleEditRecord
from apps.scheduling.tests.api_operations.fixtures import ScaleOperationApiCase


class AccessTests(ScaleOperationApiCase):
    def test_invite_only_access_and_open_link_capacity(self):
        invited = create_member("invited-scale@example.com", "Invited", "Person")
        outsider = create_member("outsider-scale@example.com", "Outside", "Person")
        self.event.status = Event.Status.ACTIVE
        self.event.opened_at = timezone.now()
        self.event.save(update_fields=["status", "opened_at", "updated_at"])
        EventInvitation.objects.create(
            event=self.event,
            email="invited-scale@example.com",
            member=invited,
            invited_by=self.organizer,
        )

        self.authenticate(outsider)
        hidden = self.client.get(f"/events?code={self.event.code}")
        self.assertEqual(hidden.status_code, 404)
        denied = self.client.post(f"/events/participants?code={self.event.code}")
        self.assertEqual(denied.status_code, 403)

        self.authenticate(invited)
        visible = self.client.get(f"/events?code={self.event.code}")
        self.assertEqual(visible.status_code, 200)
        joined = self.client.post(f"/events/participants?code={self.event.code}")
        self.assertEqual(joined.status_code, 201)

        open_event = Event.objects.create(
            code="OPENLIMIT",
            name="Open link capacity",
            organizer=self.organizer,
            status=Event.Status.ACTIVE,
            access_mode="open_link",
            start_minutes=9 * 60,
            end_minutes=10 * 60,
            slot_minutes=30,
            meeting_duration_minutes=30,
            days=[1],
        )
        existing = create_member("existing-scale@example.com", "Existing", "Person")
        Participant.objects.create(
            event=open_event,
            member=existing,
            participant_name=existing.display_name(),
            availability_inperson=[0, 0],
            availability_virtual=[0, 0],
        )
        self.authenticate(outsider)
        with override_settings(EVENT_MAX_PARTICIPANTS=1):
            capped = self.client.post(f"/events/participants?code={open_event.code}")
        self.assertEqual(capped.status_code, 409)

    def test_closed_event_blocks_organizer_entered_temporary_schedule(self):
        self.import_roster([("Temporary", "temporary-scale@example.com")])
        participant = self.event.participants.select_related("member").get()
        self.event.status = Event.Status.CLOSED
        self.event.response_deadline = timezone.now() - timedelta(days=1)
        self.event.closed_at = timezone.now()
        self.event.save(update_fields=["status", "response_deadline", "closed_at", "updated_at"])
        updated = self.client.put(
            (
                f"/events/participants/update?code={self.event.code}"
                f"&participantId={participant.member_id}"
            ),
            {
                "availabilityInperson": [1, 1],
                "availabilityVirtual": [0, 0],
                "submitted": 1,
                "expectedVersion": participant.version,
            },
            format="json",
        )
        self.assertEqual(updated.status_code, 409, updated.data)
        self.assertEqual(updated.data["errorCode"], "participant_response_locked")
        self.assertFalse(ScheduleEditRecord.objects.filter(participant=participant).exists())
