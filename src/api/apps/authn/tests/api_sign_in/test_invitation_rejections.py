from unittest.mock import patch

from apps.authn.models import ContactEmail, EmailAuthChallenge, Member
from apps.authn.tests.api_sign_in.fixtures import EventInvitationUnifiedAuthCase
from apps.scheduling.models import Event, EventInvitation, Participant


@patch("apps.authn.services.email.send_email.send_verification_email")
@patch("apps.authn.services.verification.policy._random_code", return_value="654321")
class InvitationRejectionsTests(EventInvitationUnifiedAuthCase):
    def test_wrong_event_does_not_issue_registration_for_temporary_member(
        self, _mock_code, mock_send
    ):
        member, contact, *_records = self.create_temporary_invitee()
        Event.objects.create(
            code="PROFILE2",
            name="Other event",
            organizer=self.organizer,
            status=Event.Status.ACTIVE,
            access_mode="invite_only",
            days=[1],
            start_minutes=9 * 60,
            end_minutes=10 * 60,
        )

        response = self.request_event_auth(
            email=contact.email_address,
            event_code="PROFILE2",
        )

        self.assertEqual(response.status_code, 202)
        mock_send.assert_not_called()
        self.assertFalse(
            EmailAuthChallenge.objects.filter(
                member=member,
                purpose=EmailAuthChallenge.Purpose.REGISTER,
            ).exists()
        )
        member.refresh_from_db()
        self.assertEqual(member.access_level, Member.AccessLevel.TEMPORARY)

    def test_full_or_disabled_account_is_not_claimed_as_event_temporary_registration(
        self, _mock_code, mock_send
    ):
        full = Member.objects.create_user(
            password="StrongPass123!",
            first_name="Full",
            last_name="Account",
            is_active=False,
            access_level=Member.AccessLevel.FULL,
        )
        contact = ContactEmail.objects.create(
            member=full,
            email_address="disabled-full@example.com",
            email_type="primary",
            verified=True,
        )
        participant = Participant.objects.create(
            event=self.event,
            member=full,
            participant_name="Full Account",
            availability_inperson=[0, 0],
            availability_virtual=[0, 0],
        )
        EventInvitation.objects.create(
            event=self.event,
            member=full,
            email=contact.email_address,
            invited_by=self.organizer,
        )

        response = self.request_event_auth(email=contact.email_address)

        self.assertEqual(response.status_code, 202)
        mock_send.assert_not_called()
        self.assertFalse(EmailAuthChallenge.objects.filter(member=full).exists())
        full.refresh_from_db()
        participant.refresh_from_db()
        self.assertFalse(full.is_active)
        self.assertEqual(full.access_level, Member.AccessLevel.FULL)
        self.assertEqual(participant.member_id, full.pk)
