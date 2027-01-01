from unittest.mock import patch

from django.core.cache import cache
from rest_framework.test import APITestCase

from apps.authn.models import ContactEmail, EmailAuthChallenge, Member
from apps.authn.services.email.challenges import AuthChallengeDeliveryError
from apps.authn.tests.api_code_errors.identities import (
    PURPOSE_LOGIN,
    PURPOSE_REGISTER,
    PublicEmailCodeViewEdgeCase,
)


@patch("apps.authn.services.email.send_email.send_verification_email")
@patch("apps.authn.services.verification.policy._random_code", return_value="654321")
class RegistrationTests(PublicEmailCodeViewEdgeCase):
    # ── resend code view ───────────────────────
    def test_register_resend_code_for_pending_member(self, _c, mock_send):
        pending = Member.objects.create_user(password="StrongPass123!", is_active=False)
        ContactEmail.objects.create(
            member=pending,
            email_address="pending@example.com",
            email_type="primary",
            verified=False,
        )
        resp = self.client.post(
            "/authn/register/resend-code/",
            {"email": "pending@example.com"},
            format="json",
        )
        self.assertEqual(resp.status_code, 202)
        mock_send.assert_called()

    def test_register_resend_code_no_pending_returns_400(self, _c, _s):
        resp = self.client.post(
            "/authn/register/resend-code/",
            {"email": "nobody@example.com"},
            format="json",
        )
        self.assertEqual(resp.status_code, 400)

    # ── request_code_response delivery failure (helpers) ──
    def test_login_request_code_delivery_error_returns_503(self, _c, mock_send):
        mock_send.side_effect = AuthChallengeDeliveryError("ses down")
        resp = self.client.post(
            "/authn/login/request-code/",
            {"email": "active@example.com"},
            format="json",
        )
        self.assertEqual(resp.status_code, 503)

    # ── unified request-code registration path (_create_pending_member) ──
    def test_email_auth_request_creates_pending_member_for_new_email(self, _c, mock_send):
        resp = self.client.post(
            "/authn/email-auth/request-code/",
            {"email": "brandnew@example.com", "source": "subscribe"},
            format="json",
        )
        self.assertEqual(resp.status_code, 202)
        # A pending (inactive) member with an unclaimed-then-claimed contact email is created.
        contact = ContactEmail.objects.get(email_address="brandnew@example.com")
        self.assertIsNotNone(contact.member)
        self.assertFalse(contact.member.is_active)
        mock_send.assert_called()
        # Subscribe keeps its own newsletter CTA; only the login source remaps to register.
        self.assertEqual(mock_send.call_args.kwargs["link_flow"], "auth")
        self.assertEqual(mock_send.call_args.kwargs["link_source"], "subscribe")

    def test_email_auth_request_claims_unclaimed_contact_email(self, _c, mock_send):
        # An unclaimed ContactEmail should be claimed by the new pending member.
        ContactEmail.objects.create(
            email_address="unclaimed@example.com", email_type="primary", member=None, verified=False
        )
        resp = self.client.post(
            "/authn/email-auth/request-code/",
            {"email": "unclaimed@example.com"},
            format="json",
        )
        self.assertEqual(resp.status_code, 202)
        contact = ContactEmail.objects.get(email_address="unclaimed@example.com")
        self.assertIsNotNone(contact.member)

    def test_email_auth_request_existing_active_member_logs_in(self, _c, mock_send):
        resp = self.client.post(
            "/authn/email-auth/request-code/",
            {"email": "active@example.com"},
            format="json",
        )
        self.assertEqual(resp.status_code, 202)
        # A LOGIN challenge is issued for the existing active member.
        self.assertTrue(
            EmailAuthChallenge.objects.filter(member=self.active, purpose=PURPOSE_LOGIN).exists()
        )

    def test_email_auth_request_reuses_pending_member(self, _c, mock_send):
        pending = Member.objects.create_user(password="StrongPass123!", is_active=False)
        ContactEmail.objects.create(
            member=pending,
            email_address="pending@example.com",
            email_type="primary",
            verified=False,
        )
        resp = self.client.post(
            "/authn/email-auth/request-code/",
            {"email": "pending@example.com"},
            format="json",
        )
        # An inactive member with an unverified primary contact is a pending registration.
        self.assertEqual(resp.status_code, 202)
        self.assertTrue(
            EmailAuthChallenge.objects.filter(member=pending, purpose=PURPOSE_REGISTER).exists()
        )


@patch("apps.authn.services.email.send_email.send_verification_email")
@patch("apps.authn.services.verification.policy._random_code", return_value="654321")
class RegisterViewEdgeTests(APITestCase):
    def setUp(self):
        cache.clear()

    def test_register_invalid_payload(self, _c, _s):
        resp = self.client.post("/authn/register/", {}, format="json")
        self.assertEqual(resp.status_code, 400)

    def test_register_save_delivery_error_returns_503(self, _c, mock_send):
        mock_send.side_effect = AuthChallengeDeliveryError("ses down")
        resp = self.client.post(
            "/authn/register/",
            {
                "email": "newbie@example.com",
                "password": "PlaintextPass123!",
                "password_confirm": "PlaintextPass123!",
                "first_name": "New",
                "last_name": "Bie",
                "organization": "Acme",
            },
            format="json",
        )
        self.assertEqual(resp.status_code, 503)

    def test_password_reset_verify_invalid_payload(self, _c, _s):
        resp = self.client.post("/authn/password-reset/verify-code/", {}, format="json")
        self.assertEqual(resp.status_code, 400)
