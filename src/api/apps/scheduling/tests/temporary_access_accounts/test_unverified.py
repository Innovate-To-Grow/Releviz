from django.contrib.auth import get_user_model

from apps.authn.models import ContactEmail
from apps.authn.tests.support.members import create_member
from apps.scheduling.models import EventInvitation, Participant, UserEvent
from apps.scheduling.services.invitations import (
    ManagedParticipantError,
    create_or_reuse_managed_participant,
)
from apps.scheduling.tests.temporary_access_accounts.fixtures import TemporaryAccountCoverageCase


class UnverifiedTests(TemporaryAccountCoverageCase):
    def test_unverified_full_contacts_cannot_be_bound_as_managed_participants(self):
        Member = get_user_model()
        secondary_owner = create_member("secondary-owner@example.com", "Secondary", "Owner")
        unverified_secondary = ContactEmail.objects.create(
            member=secondary_owner,
            email_address="unverified-secondary@example.com",
            email_type="secondary",
            verified=False,
        )
        pending_primary_owner = Member.objects.create_user(
            email="pending-primary@example.com",
            first_name="Pending",
            is_active=False,
            access_level="full",
        )
        pending_primary = ContactEmail.objects.create(
            member=pending_primary_owner,
            email_address="pending-primary@example.com",
            email_type="primary",
            verified=False,
        )

        for label, contact, expected_message in (
            (
                "unverified secondary",
                unverified_secondary,
                "This email belongs to an unverified full account.",
            ),
            (
                "pending primary",
                pending_primary,
                "This email belongs to an inactive account.",
            ),
        ):
            with self.subTest(label=label):
                model_counts = {
                    "members": Member.objects.count(),
                    "contacts": ContactEmail.objects.count(),
                    "participants": Participant.objects.filter(event=self.event).count(),
                    "user_events": UserEvent.objects.filter(event=self.event).count(),
                    "invitations": EventInvitation.objects.filter(event=self.event).count(),
                }
                member_snapshot = {
                    "email": contact.member.email,
                    "first_name": contact.member.first_name,
                    "last_name": contact.member.last_name,
                    "is_active": contact.member.is_active,
                    "access_level": contact.member.access_level,
                    "password": contact.member.password,
                }
                contact_snapshot = {
                    "member_id": contact.member_id,
                    "email_type": contact.email_type,
                    "verified": contact.verified,
                }

                with self.assertRaises(ManagedParticipantError) as caught:
                    create_or_reuse_managed_participant(
                        event=self.event,
                        organizer=self.organizer,
                        name="Wrongly bound person",
                        email=contact.email_address,
                    )

                self.assertEqual(caught.exception.status_code, 409)
                self.assertEqual(str(caught.exception), expected_message)
                self.assertFalse(
                    Participant.objects.filter(
                        event=self.event,
                        member_id=contact.member_id,
                    ).exists()
                )
                self.assertFalse(
                    UserEvent.objects.filter(event=self.event, member_id=contact.member_id).exists()
                )
                self.assertFalse(
                    EventInvitation.objects.filter(
                        event=self.event,
                        email=contact.email_address,
                    ).exists()
                )
                contact.refresh_from_db()
                contact.member.refresh_from_db()
                self.assertEqual(
                    {
                        "member_id": contact.member_id,
                        "email_type": contact.email_type,
                        "verified": contact.verified,
                    },
                    contact_snapshot,
                )
                self.assertEqual(
                    {
                        "email": contact.member.email,
                        "first_name": contact.member.first_name,
                        "last_name": contact.member.last_name,
                        "is_active": contact.member.is_active,
                        "access_level": contact.member.access_level,
                        "password": contact.member.password,
                    },
                    member_snapshot,
                )
                self.assertEqual(
                    {
                        "members": Member.objects.count(),
                        "contacts": ContactEmail.objects.count(),
                        "participants": Participant.objects.filter(event=self.event).count(),
                        "user_events": UserEvent.objects.filter(event=self.event).count(),
                        "invitations": EventInvitation.objects.filter(event=self.event).count(),
                    },
                    model_counts,
                )
