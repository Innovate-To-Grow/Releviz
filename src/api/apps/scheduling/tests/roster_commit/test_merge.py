from unittest.mock import patch

from apps.authn.tests.support.members import create_member
from apps.scheduling.models import Event, EventInvitation, Participant, ParticipantGroup, Weight
from apps.scheduling.services.roster_writes import capacity, selection
from apps.scheduling.tests.roster_requests.fixtures import RosterImportDatabaseEdgeCase


class MergeTests(RosterImportDatabaseEdgeCase):
    def test_merge_updates_existing_identity_invitation_weight_and_enforces_capacity(self):
        member = create_member("existing-roster-edge@example.com")
        participant = Participant.objects.create(
            event=self.event,
            member=member,
            participant_name="Old",
            hidden=True,
            availability_inperson=[1, 0],
            availability_virtual=[0, 1],
        )
        old_group = ParticipantGroup.objects.create(event=self.event, name="Old group")
        participant.groups.add(old_group)
        invitation = EventInvitation.objects.create(
            event=self.event,
            email=member.email,
            member=None,
            invited_by=None,
        )
        Weight.objects.create(event=self.event, participant=participant, weight=1, included=True)
        batch = self.preview(
            "name,email,group,weight,included\n"
            "Renamed,existing-roster-edge@example.com,New group,0.2,false"
        )
        committed = self.commit(batch)
        self.assertEqual(committed.status_code, 201, committed.data)
        self.assertEqual(committed.data["event"]["code"], self.event.code)
        self.assertEqual(committed.data["event"]["status"], Event.Status.ACTIVE)
        participant.refresh_from_db()
        invitation.refresh_from_db()
        self.assertEqual(participant.participant_name, "Renamed")
        self.assertFalse(participant.hidden)
        # A merge adds the cell's groups to the memberships already on file.
        self.assertEqual(
            list(participant.groups.values_list("name", flat=True)), ["New group", "Old group"]
        )
        self.assertFalse(participant.all_groups)
        self.assertEqual(old_group.participants.count(), 1)
        self.assertEqual(invitation.member, member)
        self.assertEqual(invitation.invited_by, self.organizer)
        weight = Weight.objects.get(participant=participant)
        self.assertEqual(weight.weight, 0.2)
        self.assertFalse(weight.included)

        unchanged = self.preview(
            "name,email,group,weight,included\n"
            "Renamed,existing-roster-edge@example.com,New group,0.2,false"
        )
        repeated_merge = self.commit(unchanged)
        self.assertEqual(repeated_merge.status_code, 201, repeated_merge.data)
        self.assertEqual(repeated_merge.data["receipt"]["updatedCount"], 1)
        self.assertEqual(
            list(participant.groups.values_list("name", flat=True)),
            ["New group", "Old group"],
        )

        # A blank cell on merge leaves the existing memberships alone, while a
        # membership-only change (no rename) still bumps the version.
        version_before = Participant.objects.get(pk=participant.pk).version
        blank_cell = self.preview("name,email,group\nRenamed,existing-roster-edge@example.com,")
        self.assertEqual(self.commit(blank_cell).status_code, 201)
        participant.refresh_from_db()
        self.assertEqual(
            list(participant.groups.values_list("name", flat=True)), ["New group", "Old group"]
        )
        self.assertEqual(participant.version, version_before)
        regrouped = self.preview(
            "name,email,group\nRenamed,existing-roster-edge@example.com,ALL; old GROUP"
        )
        self.assertEqual(self.commit(regrouped).status_code, 201)
        participant.refresh_from_db()
        self.assertEqual(participant.version, version_before + 1)
        self.assertTrue(participant.all_groups)
        # The existing spelling is reused for a case variant, and the flag
        # does not take the explicit memberships away.
        self.assertEqual(
            list(participant.groups.values_list("name", flat=True)), ["New group", "Old group"]
        )
        self.assertEqual(
            ParticipantGroup.objects.filter(event=self.event, name__iexact="old group").count(),
            1,
        )

        over_capacity = self.preview("name,email\nExtra,extra-capacity-edge@example.com")
        with patch.object(capacity, "MAX_ROSTER_ROWS", 1):
            response = self.commit(over_capacity)
        self.assertEqual(response.status_code, 409)

        EventInvitation.objects.create(
            event=self.event,
            email="invitation-only-capacity@example.com",
            invited_by=self.organizer,
        )
        invitation_capacity = self.preview(
            "name,email\nInvitation Cap,new-invitation-capacity@example.com"
        )
        with patch.object(capacity, "MAX_ROSTER_ROWS", 2):
            invitation_capacity_response = self.commit(invitation_capacity)
        self.assertEqual(invitation_capacity_response.status_code, 409)
        self.assertIn("invitation recipients", invitation_capacity_response.data["error"])

        oversized_batch = self.preview(
            "name,email\nFirst,first-commit-cap@example.com\nSecond,second-commit-cap@example.com"
        )
        with patch.object(selection, "MAX_ROSTER_ROWS", 1):
            oversized_response = self.commit(oversized_batch)
        self.assertEqual(oversized_response.status_code, 400)
        self.assertIn("at most 1", oversized_response.data["error"])
