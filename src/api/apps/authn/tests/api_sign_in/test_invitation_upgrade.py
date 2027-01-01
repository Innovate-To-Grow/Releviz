from unittest.mock import patch

from apps.authn.models import EmailAuthChallenge, Member
from apps.authn.tests.api_sign_in.fixtures import EventInvitationUnifiedAuthCase


@patch("apps.authn.services.email.send_email.send_verification_email")
@patch("apps.authn.services.verification.policy._random_code", return_value="654321")
class InvitationUpgradeTests(EventInvitationUnifiedAuthCase):
    def test_invited_temporary_member_upgrades_in_place_without_losing_event_records(
        self, _mock_code, mock_send
    ):
        member, contact, participant, invitation, user_event, session = (
            self.create_temporary_invitee()
        )
        original_ids = {
            "member": member.pk,
            "participant": participant.pk,
            "invitation": invitation.pk,
            "user_event": user_event.pk,
        }

        requested = self.request_event_auth(email=contact.email_address)

        self.assertEqual(requested.status_code, 202)
        mock_send.assert_called_once()
        challenge = EmailAuthChallenge.objects.get(
            member=member,
            purpose=EmailAuthChallenge.Purpose.REGISTER,
        )
        self.assertEqual(challenge.target_email, contact.email_address)
        self.assertEqual(mock_send.call_args.kwargs["link_source"], "event_registration")
        self.assertEqual(mock_send.call_args.kwargs["link_event"], self.event.code)

        verified = self.client.post(
            "/authn/email-auth/verify-code/",
            {"email": contact.email_address, "code": "654321"},
            format="json",
        )

        self.assertEqual(verified.status_code, 200, verified.data)
        self.assertTrue(verified.data["requires_profile_completion"])
        self.assertEqual(verified.data["next_step"], "complete_profile")
        member.refresh_from_db()
        contact.refresh_from_db()
        participant.refresh_from_db()
        invitation.refresh_from_db()
        user_event.refresh_from_db()
        session.refresh_from_db()
        self.assertEqual(member.pk, original_ids["member"])
        self.assertEqual(member.access_level, Member.AccessLevel.FULL)
        self.assertTrue(member.is_active)
        self.assertTrue(contact.verified)
        self.assertEqual(participant.pk, original_ids["participant"])
        self.assertEqual(participant.member_id, member.pk)
        # The upgrade hands the response to the person.
        self.assertIsNotNone(participant.response_claimed_at)
        self.assertEqual(invitation.pk, original_ids["invitation"])
        self.assertEqual(invitation.member_id, member.pk)
        self.assertEqual(user_event.pk, original_ids["user_event"])
        self.assertEqual(user_event.member_id, member.pk)
        self.assertIsNotNone(session.revoked_at)
