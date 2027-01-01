from django.utils import timezone

from apps.authn.tests.support.members import create_member
from apps.scheduling.models import EventInvitation, Participant, ScheduleEditRecord
from apps.scheduling.permissions import organizer_may_edit_response
from apps.scheduling.tests.temporary_access_ownership.fixtures import ResponseOwnershipCase


class EligibilityTests(ResponseOwnershipCase):
    def test_predicate_arms(self):
        now = timezone.now()
        temporary = create_member(
            "pred-temp@example.com", access_level="temporary", contact_verified=False
        )
        managed = create_member("pred-managed@example.com")
        claimed = create_member("pred-claimed@example.com")

        def participant(member, **fields):
            return Participant.objects.create(
                event=self.event,
                member=member,
                participant_name=member.display_name(),
                availability_inperson=[0, 0],
                availability_virtual=[0, 0],
                **fields,
            )

        self.assertFalse(organizer_may_edit_response(participant(self.organizer)))
        self.assertTrue(
            organizer_may_edit_response(
                participant(managed, organizer_managed=True, response_claimed_at=now)
            )
        )
        self.assertTrue(
            organizer_may_edit_response(participant(temporary, response_claimed_at=now))
        )
        self.assertTrue(organizer_may_edit_response(participant(self.full_member)))
        self.assertFalse(organizer_may_edit_response(participant(claimed, response_claimed_at=now)))

    def test_add_only_existing_full_account_is_editable_until_the_person_responds(self):
        added = self.add_only()
        self.assertEqual(added.status_code, 201, added.data)
        self.assertEqual(added.data["participant"]["accountAccess"], "full")
        self.assertTrue(added.data["participant"]["canOrganizerEditAvailability"])
        self.assertTrue(self.roster_row(self.full_member)["canOrganizerEditAvailability"])
        row = self.row(self.full_member)
        schedule = self.organizer_client.get(
            f"/events/roster/{row.pk}/schedule?code={self.event.code}"
        )
        self.assertEqual(schedule.status_code, 200, schedule.data)
        self.assertTrue(schedule.data["participant"]["canOrganizerEditAvailability"])

        draft = self.organizer_write(self.full_member)
        self.assertEqual(draft.status_code, 200, draft.data)
        submitted = self.organizer_write(self.full_member, submitted=1)
        self.assertEqual(submitted.status_code, 200, submitted.data)
        self.assertEqual(submitted.data["participant"]["submitted"], 1)
        self.assertEqual(submitted.data["participant"]["invitationStatus"], "not_sent")
        self.assertTrue(submitted.data["participant"]["canOrganizerEditAvailability"])

        invitation = EventInvitation.objects.get(event=self.event, member=self.full_member)
        self.assertEqual(invitation.status, EventInvitation.Status.SUBMITTED)
        self.assertIsNone(invitation.accepted_at)
        self.assertIsNone(invitation.joined_at)
        self.assertIsNone(invitation.first_sent_at)
        self.assertEqual(
            set(row.schedule_edit_records.values_list("source", flat=True)),
            {ScheduleEditRecord.Source.ORGANIZER},
        )
        row.refresh_from_db()
        self.assertIsNone(row.response_claimed_at)

        own = self.put(
            self.full_client,
            self.full_member,
            {
                "availabilityInperson": [1, 0],
                "submitted": 1,
                "expectedVersion": self.version(self.full_member),
            },
        )
        self.assertEqual(own.status_code, 200, own.data)
        row.refresh_from_db()
        self.assertIsNotNone(row.response_claimed_at)
        invitation.refresh_from_db()
        self.assertIsNotNone(invitation.accepted_at)
        self.assertTrue(
            row.schedule_edit_records.filter(source=ScheduleEditRecord.Source.SELF).exists()
        )

        self.assert_owned_denial(self.organizer_write(self.full_member, (1, 1)))
        renamed = self.put(
            self.organizer_client,
            self.full_member,
            {"name": "Another label", "expectedVersion": self.version(self.full_member)},
        )
        self.assert_owned_denial(renamed)
        row.refresh_from_db()
        self.assertEqual(row.availability_inperson, [1, 0])
        self.assertFalse(self.roster_row(self.full_member)["canOrganizerEditAvailability"])
