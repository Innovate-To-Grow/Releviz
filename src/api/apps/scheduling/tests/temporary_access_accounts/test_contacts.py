from unittest.mock import patch

from django.contrib.auth import get_user_model

from apps.authn.models import ContactEmail
from apps.scheduling.models import EventInvitation, UserEvent
from apps.scheduling.services.invitations import create_or_reuse_managed_participant
from apps.scheduling.tests.temporary_access_accounts.fixtures import TemporaryAccountCoverageCase


class ContactsTests(TemporaryAccountCoverageCase):
    def test_existing_orphan_contact_is_safely_claimed_by_a_new_temporary_member(self):
        email = "direct-orphan@example.com"
        contact = ContactEmail.objects.create(
            email_address=email,
            member=None,
            email_type="other",
            verified=True,
        )

        result = create_or_reuse_managed_participant(
            event=self.event,
            organizer=self.organizer,
            name="  Orphan Person  ",
            email=" DIRECT-ORPHAN@EXAMPLE.COM ",
        )

        contact.refresh_from_db()
        member = result["participant"].member
        self.assertTrue(result["memberCreated"])
        self.assertEqual(contact.member_id, member.pk)
        self.assertEqual(contact.email_type, "primary")
        self.assertFalse(contact.verified)
        self.assertEqual(member.email, email)
        self.assertEqual(member.first_name, "Orphan Person")
        self.assertEqual(member.access_level, member.AccessLevel.TEMPORARY)
        self.assertTrue(member.is_active)
        self.assertFalse(member.has_usable_password())
        self.assertEqual(result["participant"].participant_name, "Orphan Person")
        self.assertTrue(
            UserEvent.objects.filter(
                member=member,
                event=self.event,
                role="participant",
            ).exists()
        )
        invitation = EventInvitation.objects.get(event=self.event, email=email)
        self.assertEqual(invitation.member_id, member.pk)
        self.assertEqual(invitation.invited_by_id, self.organizer.pk)
        self.assertIsNone(invitation.first_sent_at)

    def test_contact_created_during_lookup_race_is_attached_when_orphaned(self):
        email = "orphan-race@example.com"

        def create_racing_orphan(*, email_address, defaults):
            contact = ContactEmail.objects.create(
                email_address=email_address,
                member=None,
                email_type="other",
                verified=True,
            )
            return contact, False

        with patch.object(
            ContactEmail.objects,
            "get_or_create",
            side_effect=create_racing_orphan,
        ):
            result = create_or_reuse_managed_participant(
                event=self.event,
                organizer=self.organizer,
                name="Race Winner",
                email=email,
            )

        contact = ContactEmail.objects.get(email_address=email)
        self.assertEqual(contact.member_id, result["participant"].member_id)
        self.assertEqual(contact.email_type, "primary")
        self.assertFalse(contact.verified)
        self.assertTrue(result["memberCreated"])

    def test_contact_created_during_lookup_race_reuses_its_existing_member(self):
        Member = get_user_model()
        email = "member-race@example.com"
        race_winner = Member.objects.create_user(
            email=email,
            first_name="Existing",
            is_active=True,
            access_level="temporary",
        )

        def create_racing_contact(*, email_address, defaults):
            contact = ContactEmail.objects.create(
                email_address=email_address,
                member=race_winner,
                email_type="primary",
                verified=False,
            )
            return contact, False

        with patch.object(
            ContactEmail.objects,
            "get_or_create",
            side_effect=create_racing_contact,
        ):
            result = create_or_reuse_managed_participant(
                event=self.event,
                organizer=self.organizer,
                name="Race Participant",
                email=email,
            )

        self.assertEqual(result["participant"].member_id, race_winner.pk)
        self.assertFalse(result["memberCreated"])
        self.assertEqual(Member.objects.filter(email=email).count(), 1)
