from django.db import connection
from django.test.utils import CaptureQueriesContext
from django.utils import timezone

from apps.scheduling.models import EventInvitation
from apps.scheduling.services.invitations import mark_invitation_for_member
from apps.scheduling.tests.temporary_access_ownership.fixtures import (
    ResponseOwnershipCase,
    client_for,
)


class InvitationsTests(ResponseOwnershipCase):
    def test_mark_invitation_accept_flag(self):
        invitation = EventInvitation.objects.create(
            event=self.event, email="full@example.com", member=None, invited_by=self.organizer
        )
        mark_invitation_for_member(
            event=self.event, member=self.full_member, submitted=True, accept=False
        )
        invitation.refresh_from_db()
        self.assertEqual(invitation.status, EventInvitation.Status.SUBMITTED)
        self.assertIsNotNone(invitation.submitted_at)
        self.assertEqual(invitation.member_id, self.full_member.pk)
        self.assertIsNone(invitation.accepted_at)
        self.assertIsNone(invitation.joined_at)

        mark_invitation_for_member(event=self.event, member=self.full_member)
        invitation.refresh_from_db()
        self.assertIsNotNone(invitation.accepted_at)
        self.assertIsNotNone(invitation.joined_at)
        self.assertEqual(invitation.status, EventInvitation.Status.SUBMITTED)

    def test_badge_is_accepted_only_by_accepted_at(self):
        self.assertEqual(self.add_only().status_code, 201)
        invitations = EventInvitation.objects.filter(event=self.event, member=self.full_member)
        invitations.update(first_sent_at=timezone.now(), status=EventInvitation.Status.SUBMITTED)

        def listed_status():
            response = self.organizer_client.get(f"/events/participants?code={self.event.code}")
            self.assertEqual(response.status_code, 200, response.data)
            return response.data["participants"][0]["invitationStatus"]

        def drawer_status():
            row = self.row(self.full_member)
            response = self.organizer_client.put(
                (
                    f"/events/participants/update?code={self.event.code}"
                    f"&participantId={self.full_member.pk}"
                ),
                {},
                format="json",
            )
            self.assertEqual(response.status_code, 200, response.data)
            self.assertEqual(response.data["participant"]["version"], row.version)
            return response.data["participant"]["invitationStatus"]

        self.assertEqual(self.roster_row(self.full_member)["invitationStatus"], "sent")
        self.assertEqual(listed_status(), "sent")
        self.assertEqual(drawer_status(), "sent")
        self.assertIsNone(self.roster_row(self.full_member, query="&invitationStatus=accepted"))
        self.assertIsNone(self.roster_row(self.full_member, query="&invitationStatus=submitted"))

        invitations.update(accepted_at=timezone.now())
        self.assertEqual(self.roster_row(self.full_member)["invitationStatus"], "accepted")
        self.assertEqual(listed_status(), "accepted")
        self.assertEqual(drawer_status(), "accepted")
        self.assertIsNotNone(self.roster_row(self.full_member, query="&invitationStatus=accepted"))

    def test_hidden_and_restored_row_keeps_claim(self):
        self.assertEqual(self.add_only().status_code, 201)
        self.assertEqual(
            self.full_client.post(f"/events/participants?code={self.event.code}", {}).status_code,
            200,
        )
        hidden = self.organizer_client.delete(
            f"/events/participants/update?code={self.event.code}"
            f"&participantId={self.full_member.pk}"
        )
        self.assertEqual(hidden.status_code, 200, hidden.data)
        restored = self.add_only()
        self.assertEqual(restored.status_code, 200, restored.data)
        self.assertTrue(restored.data["restored"])
        self.assertFalse(restored.data["participant"]["canOrganizerEditAvailability"])
        self.assertIsNotNone(self.row(self.full_member).response_claimed_at)

    def test_geometry_reset_keeps_claim(self):
        self.assertEqual(self.add_only().status_code, 201)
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
        self.event.refresh_from_db()
        moved = self.organizer_client.put(
            f"/events?code={self.event.code}",
            {"expectedVersion": self.event.version, "days": [3], "resetResponses": True},
            format="json",
        )
        self.assertEqual(moved.status_code, 200, moved.data)
        self.assertEqual(moved.data["responsesReset"], 1)
        row = self.row(self.full_member)
        self.assertFalse(row.submitted)
        self.assertIsNotNone(row.response_claimed_at)
        self.assert_owned_denial(self.organizer_write(self.full_member))

    def test_roster_flag_adds_no_queries(self):
        def counts():
            with CaptureQueriesContext(connection) as roster:
                response = self.organizer_client.get(f"/events/roster?code={self.event.code}")
            self.assertEqual(response.status_code, 200)
            with CaptureQueriesContext(connection) as listing:
                response = self.organizer_client.get(f"/events/participants?code={self.event.code}")
            self.assertEqual(response.status_code, 200)
            return len(roster), len(listing), len(response.data["participants"])

        self.assertEqual(self.add_only().status_code, 201)
        roster_one, listing_one, listed = counts()
        self.assertEqual(listed, 1)
        for index in range(5):
            member = self.fresh_full_account(f"count-{index}")
            if index % 2:
                self.assertEqual(
                    client_for(member)
                    .post(f"/events/participants?code={self.event.code}", {})
                    .status_code,
                    200,
                )
        roster_six, listing_six, listed = counts()
        self.assertEqual(listed, 6)
        self.assertEqual(roster_six, roster_one)
        self.assertEqual(listing_six, listing_one)
