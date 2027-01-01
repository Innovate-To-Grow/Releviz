from unittest.mock import patch

from django.test import override_settings

from apps.authn.services.email.challenges import AuthChallengeDeliveryError, AuthChallengeThrottled
from apps.authn.tests.admin_login_codes.fixtures import LOGIN_URL
from apps.authn.tests.support.admin_login import AdminLoginViewCase


@override_settings(ROOT_URLCONF="config.urls")
class ResendTests(AdminLoginViewCase):
    # ── resend ──────────────────────────────────────────────────────
    @patch("apps.authn.endpoints.admin_login.email_code.issue_email_challenge")
    def test_resend_action(self, mock_issue):
        # Step 1
        self.client.post(LOGIN_URL, {"email": "admin@example.com"})

        # Resend
        mock_issue.reset_mock()
        resp = self.client.post(LOGIN_URL, {"action": "resend"})
        self.assertEqual(resp.status_code, 200)
        mock_issue.assert_called_once()
        self.assertContains(resp, "A new verification code has been sent")

    @patch("apps.authn.endpoints.admin_login.email_code.issue_email_challenge")
    def test_resend_delivery_failure_shows_message(self, mock_issue):
        # Step 1: submit email successfully
        self.client.post(LOGIN_URL, {"email": "admin@example.com"})

        # Resend fails
        mock_issue.reset_mock()
        mock_issue.side_effect = AuthChallengeDeliveryError("Failed to send verification email.")
        resp = self.client.post(LOGIN_URL, {"action": "resend"})
        self.assertEqual(resp.status_code, 200)
        self.assertContains(resp, "Failed to send verification code")

    @patch("apps.authn.endpoints.admin_login.email_code.issue_email_challenge")
    def test_resend_throttled_shows_message(self, mock_issue):
        """Resend that hits rate limit shows the throttle message, not an error page."""
        self.client.post(LOGIN_URL, {"email": "admin@example.com"})

        mock_issue.reset_mock()
        mock_issue.side_effect = AuthChallengeThrottled(
            "Please wait before requesting another code."
        )
        resp = self.client.post(LOGIN_URL, {"action": "resend"})
        self.assertEqual(resp.status_code, 200)
        self.assertContains(resp, "Please wait before requesting another code")
        # Should still show code form
        self.assertContains(resp, 'name="code"')

    @patch("apps.authn.endpoints.admin_login.email_code.issue_email_challenge")
    def test_resend_with_deleted_member_resets_to_email(self, mock_issue):
        """If the member is deleted between steps, resend should reset to email form."""
        self.client.post(LOGIN_URL, {"email": "admin@example.com"})

        # Delete the member
        self.staff.delete()

        mock_issue.reset_mock()
        resp = self.client.post(LOGIN_URL, {"action": "resend"})
        self.assertEqual(resp.status_code, 200)
        self.assertContains(resp, 'name="email"')
        mock_issue.assert_not_called()

    @patch("apps.authn.endpoints.admin_login.email_code.issue_email_challenge")
    def test_resend_with_demoted_member_resets_to_email(self, mock_issue):
        """If the member loses staff status, resend should reset to email form."""
        self.client.post(LOGIN_URL, {"email": "admin@example.com"})

        self.staff.is_staff = False
        self.staff.save()

        mock_issue.reset_mock()
        resp = self.client.post(LOGIN_URL, {"action": "resend"})
        self.assertEqual(resp.status_code, 200)
        self.assertContains(resp, 'name="email"')
        mock_issue.assert_not_called()
