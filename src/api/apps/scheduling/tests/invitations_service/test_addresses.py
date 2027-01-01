from django.utils import timezone

from apps.authn.tests.support.members import create_member
from apps.scheduling.models import EventInvitation
from apps.scheduling.payloads import api_invitation
from apps.scheduling.services.invitations import resolve_invited_member, split_invitation_emails
from apps.scheduling.tests.invitations_service.fixtures import InvitationServiceCase


class AddressesTests(InvitationServiceCase):
    def test_email_parsing_member_resolution_and_api_shape(self):
        emails, invalid = split_invitation_emails(
            [" Participant@Example.com ", "", "other@example.com", "bad", "other@example.com"]
        )
        self.assertEqual(emails, ["participant@example.com", "other@example.com"])
        self.assertEqual(invalid, ["bad"])
        string_emails, _ = split_invitation_emails("a@example.com; b@example.com\nA@example.com")
        self.assertEqual(string_emails, ["a@example.com", "b@example.com"])
        self.assertEqual(resolve_invited_member("participant@example.com"), self.participant)
        unverified = create_member("unverified@example.com", contact_verified=False)
        self.assertIsNone(resolve_invited_member(unverified.email))

        invitation = EventInvitation.objects.create(
            event=self.event,
            email="upper@example.com",
            member=self.participant,
            invited_by=self.organizer,
            custom_message="Bring notes",
        )
        invitation.last_sent_at = timezone.now()
        invitation.accepted_at = timezone.now()
        invitation.opened_at = timezone.now()
        invitation.joined_at = timezone.now()
        invitation.draft_saved_at = timezone.now()
        invitation.status = EventInvitation.Status.DRAFT_SAVED
        invitation.save()
        data = api_invitation(invitation)
        self.assertEqual(data["email"], "upper@example.com")
        self.assertEqual(data["memberId"], str(self.participant.pk))
        self.assertEqual(data["statusLabel"], "Draft saved")
        self.assertTrue(data["awaitingReminder"])
        self.assertIsNotNone(data["openedAt"])
        self.assertIsNotNone(data["joinedAt"])
        self.assertIsNotNone(data["draftSavedAt"])
        self.assertIsNone(data["submittedAt"])
        self.assertEqual(data["customMessage"], "Bring notes")
        self.assertIn("upper@example.com", str(invitation))
