from django.contrib.auth import get_user_model
from django.core import mail
from django.utils import timezone
from rest_framework.test import APIClient

from apps.authn.models import ContactEmail
from apps.authn.services.account.auth_email import resolve_login_identifier
from apps.scheduling.models import EventInvitation, Participant, TemporaryEventSession
from apps.scheduling.permissions import has_event_invitation, verified_invitation_emails
from apps.scheduling.services.invitations import (
    mark_invitation_for_member,
    member_invitation_emails,
)
from apps.scheduling.tests.temporary_access_managed.fixtures import (
    ORGANIZER_EMAIL,
    OrganizerManagedParticipantCase,
)


class ScheduleEntryTests(OrganizerManagedParticipantCase):
    def test_organizer_enters_a_schedule_without_touching_invitations(self):
        invited = self.invite("third@example.com")
        self.assertEqual(invited.status_code, 202, invited.data)
        own_invitation = EventInvitation.objects.create(
            event=self.event,
            email=ORGANIZER_EMAIL,
            member=self.organizer,
            invited_by=self.organizer,
            first_sent_at=timezone.now(),
        )
        before = list(
            EventInvitation.objects.filter(event=self.event)
            .order_by("email")
            .values("email", "status", "joined_at", "submitted_at", "draft_saved_at")
        )
        self.assertEqual(len(before), 2)

        created = self.add_managed("Grandma Ruth")
        self.assertEqual(created.status_code, 201, created.data)
        member_id = created.data["participant"]["id"]
        managed_member = get_user_model().objects.get(pk=member_id)
        # The organizer's own sent invitation must not colour the managed row.
        self.assert_managed_row(created.data["participant"], name="Grandma Ruth")
        fresh_row = next(row for row in self.roster_rows() if row["memberId"] == member_id)
        self.assertEqual(fresh_row["invitationStatus"], "not_sent")

        saved = self.organizer_client.put(
            f"/events/participants/update?code={self.event.code}&participantId={member_id}",
            {
                "availabilityInperson": [1, 1],
                "availabilityVirtual": [0, 1],
                "submitted": 1,
                "expectedVersion": created.data["participant"]["version"],
            },
            format="json",
        )
        self.assertEqual(saved.status_code, 200, saved.data)
        self.assertEqual(saved.data["participant"]["submitted"], 1)
        # The Invitation badge only describes email: nothing was ever sent.
        self.assertEqual(saved.data["participant"]["invitationStatus"], "not_sent")
        self.assertEqual(saved.data["participant"]["email"], ORGANIZER_EMAIL)
        self.assertTrue(saved.data["participant"]["organizerManaged"])
        participant = Participant.objects.get(member_id=member_id)
        self.assertTrue(participant.submitted)
        self.assertEqual(participant.availability_inperson, [1, 1])
        self.assertEqual(participant.version, created.data["participant"]["version"] + 1)
        row = next(row for row in self.roster_rows() if row["memberId"] == member_id)
        self.assertEqual(row["invitationStatus"], "not_sent")
        self.assertTrue(row["submitted"])

        mark_invitation_for_member(event=self.event, member=managed_member, submitted=True)
        self.assertEqual(member_invitation_emails(managed_member), set())
        after = list(
            EventInvitation.objects.filter(event=self.event)
            .order_by("email")
            .values("email", "status", "joined_at", "submitted_at", "draft_saved_at")
        )
        self.assertEqual(after, before)
        own_invitation.refresh_from_db()
        self.assertEqual(own_invitation.status, EventInvitation.Status.INVITED)
        self.assertIsNone(own_invitation.submitted_at)
        self.assertEqual(EventInvitation.objects.filter(event=self.event).count(), 2)

    def test_shared_address_never_resolves_to_a_managed_person(self):
        created = self.add_managed("Grandma Ruth")
        self.assertEqual(created.status_code, 201, created.data)
        managed_member = get_user_model().objects.get(pk=created.data["participant"]["id"])
        ContactEmail.objects.create(
            member=self.organizer,
            email_address="alias@example.com",
            email_type="secondary",
            verified=False,
        )

        self.assertEqual(resolve_login_identifier(ORGANIZER_EMAIL).member, self.organizer)
        self.assertIsNone(resolve_login_identifier("alias@example.com"))
        self.assertFalse(has_event_invitation(self.event, managed_member))
        self.assertEqual(verified_invitation_emails(managed_member), set())
        self.assertEqual(member_invitation_emails(managed_member), set())

        own_invitation = EventInvitation.objects.create(
            event=self.event,
            email=ORGANIZER_EMAIL,
            member=self.organizer,
            invited_by=self.organizer,
            first_sent_at=timezone.now(),
        )
        opened = APIClient().post(
            "/events/temp-access/open",
            {"code": self.event.code, "invitationToken": str(own_invitation.access_token)},
            format="json",
        )
        self.assertEqual(opened.status_code, 404)
        self.assertEqual(opened.data["errorCode"], "temp_invitation_inactive")
        self.assertFalse(TemporaryEventSession.objects.exists())
        own_invitation.refresh_from_db()
        self.assertIsNone(own_invitation.opened_at)
        self.assertEqual(len(mail.outbox), 0)

    def test_organizer_joins_alongside_managed_people(self):
        self.assertEqual(self.add_managed("Grandma Ruth").status_code, 201)
        joined = self.organizer_client.post(
            f"/events/participants?code={self.event.code}",
            {},
            format="json",
        )
        self.assertEqual(joined.status_code, 201, joined.data)
        self.assertEqual(joined.data["participant"]["id"], str(self.organizer.pk))
        self.assertEqual(Participant.objects.filter(event=self.event).count(), 2)

        rows = {row["name"]: row for row in self.roster_rows()}
        self.assert_managed_row(rows["Grandma Ruth"], name="Grandma Ruth")
        own = rows["Event Owner"]
        self.assertEqual(own["memberId"], str(self.organizer.pk))
        self.assertEqual(own["email"], ORGANIZER_EMAIL)
        self.assertEqual(own["accountAccess"], "full")
        self.assertFalse(own["organizerManaged"])
        self.assertFalse(own["canOrganizerEditAvailability"])
        self.assertIsNotNone(
            Participant.objects.get(event=self.event, member=self.organizer).response_claimed_at
        )
