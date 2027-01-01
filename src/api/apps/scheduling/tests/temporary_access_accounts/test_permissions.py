from django.contrib.auth import get_user_model
from django.utils import timezone
from rest_framework.test import APIClient

from apps.authn.models import ContactEmail
from apps.authn.tests.support.members import create_member
from apps.scheduling.models import EventInvitation, Participant, UserEvent
from apps.scheduling.payloads import api_participant
from apps.scheduling.services.invitations import create_or_reuse_managed_participant
from apps.scheduling.services.slots.availability import default_availability
from apps.scheduling.tests.temporary_access_accounts.fixtures import TemporaryAccountCoverageCase


class PermissionsTests(TemporaryAccountCoverageCase):
    def test_private_participant_payload_falls_back_to_contact_and_email_invitation(self):
        Member = get_user_model()
        member = Member.objects.create_user(
            email="",
            first_name="Contact",
            is_active=True,
        )
        ContactEmail.objects.create(
            member=member,
            email_address="contact-only@example.com",
            email_type="primary",
            verified=True,
        )
        participant = Participant.objects.create(
            event=self.event,
            member=member,
            participant_name="Contact participant",
            availability_inperson=default_availability(self.event),
            availability_virtual=default_availability(self.event),
            # Never organizer-added (the invitation below is not member-linked).
            response_claimed_at=timezone.now(),
        )
        EventInvitation.objects.create(
            event=self.event,
            email="contact-only@example.com",
            member=None,
            invited_by=self.organizer,
            first_sent_at=timezone.now(),
        )

        payload = api_participant(participant, organizer_private=True)

        self.assertEqual(payload["email"], "contact-only@example.com")
        self.assertEqual(payload["invitationStatus"], "sent")
        self.assertEqual(payload["accountAccess"], "full")
        self.assertFalse(payload["canOrganizerEditAvailability"])

    def test_private_participant_payload_handles_a_direct_invitation_and_no_email(self):
        directly_invited = create_member("direct@example.com", "Direct", "Invite")
        direct_participant = Participant.objects.create(
            event=self.event,
            member=directly_invited,
            participant_name="Direct participant",
            availability_inperson=default_availability(self.event),
            availability_virtual=default_availability(self.event),
        )
        EventInvitation.objects.create(
            event=self.event,
            email="direct@example.com",
            member=directly_invited,
            invited_by=self.organizer,
        )
        direct_payload = api_participant(direct_participant, organizer_private=True)
        self.assertEqual(direct_payload["invitationStatus"], "not_sent")

        Member = get_user_model()
        no_email_member = Member.objects.create_user(first_name="No email", is_active=True)
        no_email_participant = Participant.objects.create(
            event=self.event,
            member=no_email_member,
            participant_name="No email participant",
            availability_inperson=default_availability(self.event),
            availability_virtual=default_availability(self.event),
        )
        no_email_payload = api_participant(no_email_participant, organizer_private=True)
        self.assertEqual(no_email_payload["email"], "")
        self.assertEqual(no_email_payload["invitationStatus"], "not_sent")

    def test_private_participant_payload_uses_event_alias_instead_of_primary_email(self):
        member = create_member("personal@example.com", "Alias", "Member")
        ContactEmail.objects.create(
            member=member,
            email_address="work-alias@example.com",
            email_type="secondary",
            verified=True,
        )
        member_count = get_user_model().objects.count()
        result = create_or_reuse_managed_participant(
            event=self.event,
            organizer=self.organizer,
            name="Event alias",
            email="work-alias@example.com",
        )

        payload = api_participant(result["participant"], organizer_private=True)

        self.assertEqual(result["participant"].member_id, member.pk)
        self.assertFalse(result["memberCreated"])
        self.assertEqual(get_user_model().objects.count(), member_count)
        self.assertTrue(
            UserEvent.objects.filter(
                event=self.event,
                member=member,
                role="participant",
            ).exists()
        )
        self.assertEqual(result["invitation"].member_id, member.pk)
        self.assertEqual(payload["email"], "work-alias@example.com")
        self.assertNotEqual(payload["email"], "personal@example.com")
        self.assertEqual(payload["accountAccess"], "full")
        # Added by the organizer and not yet claimed by the person.
        self.assertTrue(payload["canOrganizerEditAvailability"])

    def test_organizer_participant_listing_ignores_duplicate_member_invitations(self):
        first = create_member("first@example.com", "First", "Member")
        second = create_member("second@example.com", "Second", "Member")
        for member in (first, second):
            Participant.objects.create(
                event=self.event,
                member=member,
                participant_name=member.display_name(),
                availability_inperson=default_availability(self.event),
                availability_virtual=default_availability(self.event),
            )

        EventInvitation.objects.create(
            event=self.event,
            email="second@example.com",
            member=second,
            invited_by=self.organizer,
        )
        EventInvitation.objects.create(
            event=self.event,
            email="first-alias@example.com",
            member=first,
            invited_by=self.organizer,
        )
        EventInvitation.objects.create(
            event=self.event,
            email="first@example.com",
            member=first,
            invited_by=self.organizer,
        )

        client = APIClient()
        client.force_authenticate(self.organizer)
        response = client.get(f"/events/participants?code={self.event.code}")

        self.assertEqual(response.status_code, 200)
        self.assertEqual(len(response.data["participants"]), 2)
