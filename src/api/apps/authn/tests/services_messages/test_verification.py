from unittest.mock import patch

from django.test import TestCase, override_settings

from apps.authn.services.email.actions import render_email_body
from apps.authn.services.email.send_email import send_verification_email


class SendVerificationEmailTests(TestCase):
    """Tests for the full send_verification_email flow."""

    @override_settings(FRONTEND_URL="https://www.example.com")
    def test_render_body_includes_register_continue_link(self):
        html = render_email_body(
            recipient="new-user@example.com",
            code="123456",
            purpose="register",
            link_flow="register",
            link_source="register",
        )

        self.assertIn("Continue Registration", html)
        self.assertIn("email-auth-link#flow=register", html)
        self.assertIn("source=register", html)
        self.assertIn("email=new-user%40example.com", html)
        self.assertIn("code=123456", html)
        self.assertIn("Releviz security", html)
        self.assertIn("/brand/releviz-logo.png", html)
        self.assertNotIn("Innovate to Grow", html)

    @override_settings(FRONTEND_URL="https://www.example.com")
    def test_render_body_includes_login_link_for_public_auth(self):
        html = render_email_body(
            recipient="member@example.com",
            code="123456",
            purpose="login",
            link_flow="auth",
            link_source="login",
        )

        self.assertIn("Sign In to Your Account", html)
        self.assertIn("email-auth-link#flow=auth", html)
        self.assertIn("source=login", html)
        self.assertIn("email=member%40example.com", html)

    @override_settings(FRONTEND_URL="https://www.example.com")
    def test_render_body_includes_event_param_for_event_registration(self):
        html = render_email_body(
            recipient="member@example.com",
            code="123456",
            purpose="login",
            link_flow="auth",
            link_source="event_registration",
            link_event="fall-showcase",
        )

        self.assertIn("Continue to Event Registration", html)
        self.assertIn("event=fall-showcase", html)

    @override_settings(FRONTEND_URL="https://www.example.com")
    def test_render_body_omits_event_param_when_no_event(self):
        html = render_email_body(
            recipient="member@example.com",
            code="123456",
            purpose="login",
            link_flow="auth",
            link_source="event_registration",
            link_event="",
        )

        self.assertIn("email-auth-link#flow=auth", html)
        self.assertNotIn("event=", html)

    @override_settings(FRONTEND_URL="https://www.example.com")
    def test_render_body_omits_public_link_for_admin_login(self):
        html = render_email_body(
            recipient="admin@example.com",
            code="123456",
            purpose="admin_login",
        )

        self.assertNotIn("email-auth-link", html)
        self.assertNotIn("Continue Registration", html)
        self.assertNotIn("Sign In to Your Account", html)

    @override_settings(FRONTEND_URL="https://www.example.com")
    @patch("apps.authn.services.email.transport._send_via_ses", return_value=True)
    def test_register_purpose_sends_verify_subject_with_continue_registration_cta(self, mock_ses):
        send_verification_email(
            recipient="new-user@example.com",
            code="123456",
            purpose="register",
            link_flow="register",
            link_source="register",
        )

        mock_ses.assert_called_once()
        self.assertEqual(mock_ses.call_args.kwargs["subject"], "Verify your email - Releviz")
        html = mock_ses.call_args.kwargs["html_body"]
        self.assertIn("Verify your email", html)
        self.assertIn("Continue Registration", html)
        self.assertIn("email-auth-link#flow=register", html)
        self.assertIn("source=register", html)
        self.assertNotIn("Sign In to Your Account", html)

    @patch("apps.authn.services.email.transport._send_via_ses", return_value=True)
    def test_ses_success_completes(self, mock_ses):
        send_verification_email(recipient="a@b.com", code="123456", purpose="admin_login")
        mock_ses.assert_called_once()

    @patch("apps.authn.services.email.transport._send_via_ses", return_value=False)
    def test_ses_failure_raises(self, mock_ses):
        with self.assertRaises(RuntimeError):
            send_verification_email(recipient="a@b.com", code="123456", purpose="admin_login")
        mock_ses.assert_called_once()
