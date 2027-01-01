from unittest.mock import patch

from django.test import override_settings

from apps.authn.models import ContactEmail, Member
from apps.authn.models.security import EmailAuthChallenge
from apps.authn.services.email.challenges import AuthChallengeDeliveryError, AuthChallengeThrottled
from apps.authn.tests.admin_login_codes.fixtures import LOGIN_URL, PURPOSE
from apps.authn.tests.support.admin_login import AdminLoginViewCase


@override_settings(ROOT_URLCONF="config.urls")
class RequestTests(AdminLoginViewCase):
    # ── email step ──────────────────────────────────────────────────
    @patch("apps.authn.endpoints.admin_login.email_code.issue_email_challenge")
    def test_post_valid_email_sends_code(self, mock_issue):
        resp = self.client.post(LOGIN_URL, {"email": "admin@example.com"})
        self.assertEqual(resp.status_code, 200)
        mock_issue.assert_called_once()
        call_kwargs = mock_issue.call_args.kwargs
        self.assertEqual(call_kwargs["member"], self.staff)
        self.assertEqual(call_kwargs["purpose"], PURPOSE)
        self.assertEqual(call_kwargs["target_email"], "admin@example.com")
        # Should show code form
        self.assertContains(resp, 'name="code"')
        self.assertContains(resp, "Verify and sign in")
        # Session should be on code step
        self.assertEqual(self.client.session.get("admin_login_step"), "code")

    @patch("apps.authn.endpoints.admin_login.email_code.issue_email_challenge")
    def test_post_email_case_insensitive(self, mock_issue):
        """Email lookup should be case-insensitive."""
        resp = self.client.post(LOGIN_URL, {"email": "ADMIN@Example.COM"})
        self.assertEqual(resp.status_code, 200)
        mock_issue.assert_called_once()

    def test_post_non_staff_email_shows_error(self):
        resp = self.client.post(LOGIN_URL, {"email": "regular@example.com"})
        self.assertEqual(resp.status_code, 200)
        self.assertContains(resp, "Unable to send verification code")
        # Should still show email form
        self.assertContains(resp, 'name="email"')
        # No challenge created
        self.assertEqual(EmailAuthChallenge.objects.filter(purpose=PURPOSE).count(), 0)

    def test_post_unknown_email_shows_error(self):
        resp = self.client.post(LOGIN_URL, {"email": "unknown@example.com"})
        self.assertEqual(resp.status_code, 200)
        self.assertContains(resp, "Unable to send verification code")

    def test_post_empty_email_shows_error(self):
        """Empty email should fail form validation."""
        resp = self.client.post(LOGIN_URL, {"email": ""})
        self.assertEqual(resp.status_code, 200)
        self.assertContains(resp, 'name="email"')

    def test_post_invalid_email_format_shows_error(self):
        """Malformed email should fail form validation."""
        resp = self.client.post(LOGIN_URL, {"email": "not-an-email"})
        self.assertEqual(resp.status_code, 200)
        self.assertContains(resp, 'name="email"')

    def test_unverified_email_shows_error(self):
        """Staff member with unverified email cannot receive a verification code."""
        unverified_staff = Member.objects.create_user(
            password="testpass123", is_staff=True, is_active=True
        )
        ContactEmail.objects.create(
            member=unverified_staff,
            email_address="unverified@example.com",
            email_type="primary",
            verified=False,
        )
        resp = self.client.post(LOGIN_URL, {"email": "unverified@example.com"})
        self.assertEqual(resp.status_code, 200)
        self.assertContains(resp, "Unable to send verification code")

    def test_inactive_staff_email_shows_error(self):
        """Inactive staff member should not be able to request a code."""
        inactive_staff = Member.objects.create_user(
            password="testpass123", is_staff=True, is_active=False
        )
        ContactEmail.objects.create(
            member=inactive_staff,
            email_address="inactive@example.com",
            email_type="primary",
            verified=True,
        )
        resp = self.client.post(LOGIN_URL, {"email": "inactive@example.com"})
        self.assertEqual(resp.status_code, 200)
        self.assertContains(resp, "Unable to send verification code")

    def test_staff_with_no_contact_email_shows_error(self):
        """Staff member without any ContactEmail cannot log in via email code."""
        Member.objects.create_user(password="testpass123", is_staff=True, is_active=True)
        # No ContactEmail created
        resp = self.client.post(LOGIN_URL, {"email": "nocontact@example.com"})
        self.assertEqual(resp.status_code, 200)
        self.assertContains(resp, "Unable to send verification code")

    @patch("apps.authn.endpoints.admin_login.email_code.issue_email_challenge")
    def test_throttled_shows_error(self, mock_issue):
        mock_issue.side_effect = AuthChallengeThrottled("Too many codes requested.")
        resp = self.client.post(LOGIN_URL, {"email": "admin@example.com"})
        self.assertEqual(resp.status_code, 200)
        self.assertContains(resp, "Too many codes requested")

    @patch("apps.authn.endpoints.admin_login.email_code.issue_email_challenge")
    def test_delivery_failure_shows_error(self, mock_issue):
        mock_issue.side_effect = AuthChallengeDeliveryError("Failed to send verification email.")
        resp = self.client.post(LOGIN_URL, {"email": "admin@example.com"})
        self.assertEqual(resp.status_code, 200)
        self.assertContains(resp, "Failed to send verification code")
        # Should stay on email form so user can retry
        self.assertContains(resp, 'name="email"')

    @patch("apps.authn.endpoints.admin_login.email_code.issue_email_challenge")
    def test_delivery_failure_does_not_advance_to_code_step(self, mock_issue):
        """When email delivery fails, session should NOT move to 'code' step."""
        mock_issue.side_effect = AuthChallengeDeliveryError("boom")
        self.client.post(LOGIN_URL, {"email": "admin@example.com"})
        self.assertNotEqual(self.client.session.get("admin_login_step"), "code")
