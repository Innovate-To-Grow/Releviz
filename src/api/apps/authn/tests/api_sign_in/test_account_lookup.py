from unittest.mock import patch

from apps.authn.models import ContactEmail, EmailAuthChallenge
from apps.authn.tests.support.email_codes import EmailCodeAccountCase


@patch("apps.authn.services.email.send_email.send_verification_email")
@patch("apps.authn.services.verification.policy._random_code", return_value="654321")
class AccountLookupTests(EmailCodeAccountCase):
    def test_unified_email_auth_new_email_from_login_form_emails_register_link(
        self, _mock_code, mock_send
    ):
        request_response = self.client.post(
            "/authn/email-auth/request-code/",
            {"email": "fresh-signup@example.com", "next": "/dashboard"},
            format="json",
        )

        self.assertEqual(request_response.status_code, 202)
        mock_send.assert_called_once()
        self.assertEqual(mock_send.call_args.kwargs["purpose"], "register")
        self.assertEqual(mock_send.call_args.kwargs["link_flow"], "register")
        self.assertEqual(mock_send.call_args.kwargs["link_source"], "register")
        self.assertEqual(mock_send.call_args.kwargs["link_next"], "/dashboard")
        contact = ContactEmail.objects.get(email_address="fresh-signup@example.com")
        pending = contact.member
        challenge = EmailAuthChallenge.objects.get(
            member=pending,
            purpose=EmailAuthChallenge.Purpose.REGISTER,
        )
        self.assertEqual(challenge.status, EmailAuthChallenge.Status.PENDING)

        verify_response = self.client.post(
            "/authn/register/verify-code/",
            {"email": "fresh-signup@example.com", "code": "654321"},
            format="json",
        )

        pending.refresh_from_db()
        contact.refresh_from_db()
        challenge.refresh_from_db()
        self.assertEqual(verify_response.status_code, 200)
        self.assertIn("access", verify_response.data)
        self.assertTrue(pending.is_active)
        self.assertTrue(contact.verified)
        self.assertEqual(challenge.status, EmailAuthChallenge.Status.CONSUMED)

    def test_unified_email_auth_explicit_login_source_for_new_email_remaps_to_register(
        self, _mock_code, mock_send
    ):
        response = self.client.post(
            "/authn/email-auth/request-code/",
            {"email": "fresh-signup@example.com", "source": "login"},
            format="json",
        )

        self.assertEqual(response.status_code, 202)
        self.assertEqual(mock_send.call_args.kwargs["purpose"], "register")
        self.assertEqual(mock_send.call_args.kwargs["link_flow"], "register")
        self.assertEqual(mock_send.call_args.kwargs["link_source"], "register")

    def test_unified_email_auth_uses_login_flow_for_verified_contact_email(
        self, _mock_code, _mock_send
    ):
        request_response = self.client.post(
            "/authn/email-auth/request-code/",
            {"email": self.alias.email_address},
            format="json",
        )

        self.assertEqual(request_response.status_code, 202)
        self.assertNotIn("flow", request_response.data)

        verify_response = self.client.post(
            "/authn/email-auth/verify-code/",
            {"email": self.alias.email_address, "code": "654321"},
            format="json",
        )

        self.assertEqual(verify_response.status_code, 200)
        self.assertEqual(verify_response.data["user"]["email"], self.primary_email.email_address)
        self.assertEqual(verify_response.data["next_step"], "complete_profile")
        self.assertTrue(verify_response.data["requires_profile_completion"])

    def test_unified_email_auth_creates_pending_member_without_password(
        self, _mock_code, _mock_send
    ):
        request_response = self.client.post(
            "/authn/email-auth/request-code/",
            {"email": "new-flow@example.com"},
            format="json",
        )

        self.assertEqual(request_response.status_code, 202)
        self.assertNotIn("flow", request_response.data)
        primary_contact = ContactEmail.objects.get(email_address="new-flow@example.com")
        pending = primary_contact.member
        self.assertFalse(pending.is_active)
        self.assertFalse(pending.has_usable_password())
        self.assertEqual(pending.first_name, "")
        self.assertTrue(primary_contact.subscribe)

        verify_response = self.client.post(
            "/authn/email-auth/verify-code/",
            {"email": "new-flow@example.com", "code": "654321"},
            format="json",
        )

        pending.refresh_from_db()
        primary_contact.refresh_from_db()
        self.assertEqual(verify_response.status_code, 200)
        self.assertTrue(pending.is_active)
        self.assertTrue(primary_contact.subscribe)
        self.assertEqual(verify_response.data["next_step"], "complete_profile")
        self.assertTrue(verify_response.data["requires_profile_completion"])
        self.assertIn("access", verify_response.data)

    def test_unified_email_auth_rejects_conflicting_contact_email(self, _mock_code, _mock_send):
        ContactEmail.objects.create(
            member=self.member,
            email_address="blocked@example.com",
            email_type="other",
            verified=False,
        )

        response = self.client.post(
            "/authn/email-auth/request-code/",
            {"email": "blocked@example.com"},
            format="json",
        )

        self.assertEqual(response.status_code, 202)
        self.assertEqual(response.data["message"], "Check your email for a verification code.")
        self.assertEqual(EmailAuthChallenge.objects.count(), 0)
