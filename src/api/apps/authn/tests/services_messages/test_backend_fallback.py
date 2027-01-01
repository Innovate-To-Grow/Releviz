from unittest.mock import patch

from django.core import mail
from django.test import TestCase, override_settings

from apps.authn.services.email.send_email import (
    send_admin_invitation_email,
    send_notification_email,
    send_verification_email,
)
from apps.authn.services.email.transport import _send_via_django_backend
from apps.authn.tests.services_messages.invitations import admin_invitation


class DjangoBackendFallbackTests(TestCase):
    """The Django email backend stands in wherever SES is deliberately absent."""

    def test_disabled_by_default(self):
        self.assertFalse(
            _send_via_django_backend(recipient="a@b.com", subject="Hi", html_body="<p>Hi</p>")
        )

    @override_settings(PRINT_EMAILS_TO_TERMINAL=True)
    def test_terminal_print_mode_bypasses_backend_without_fallback_flag(self):
        with patch("apps.mail.messages.terminal_output.print") as print_mock:
            sent = _send_via_django_backend(
                recipient="a@b.com", subject="Your code", html_body="<p>Code 123456</p>"
            )

        self.assertTrue(sent)
        self.assertEqual(len(mail.outbox), 0)
        rendered = "\n".join(call.args[0] for call in print_mock.call_args_list)
        self.assertIn("Your code", rendered)
        self.assertIn("a@b.com", rendered)
        self.assertIn("Code 123456", rendered)

    @override_settings(PRINT_EMAILS_TO_TERMINAL=True)
    @patch("apps.mail.messages.terminal_output.print")
    def test_verification_email_prints_to_terminal(self, print_mock):
        send_verification_email(recipient="a@b.com", code="123456", purpose="login")

        rendered = "\n".join(call.args[0] for call in print_mock.call_args_list)
        self.assertIn("123456", rendered)
        self.assertEqual(len(mail.outbox), 0)

    @override_settings(AUTH_EMAIL_DJANGO_BACKEND_FALLBACK=True)
    def test_sends_html_and_plain_text_alternatives(self):
        sent = _send_via_django_backend(
            recipient="a@b.com", subject="Your code", html_body="<p>Code 123456</p>"
        )

        self.assertTrue(sent)
        self.assertEqual(len(mail.outbox), 1)
        message = mail.outbox[0]
        self.assertEqual(message.subject, "Your code")
        self.assertEqual(message.to, ["a@b.com"])
        self.assertIn("Code 123456", message.body)
        self.assertEqual(message.alternatives[0][1], "text/html")

    @override_settings(AUTH_EMAIL_DJANGO_BACKEND_FALLBACK=True)
    def test_reports_failure_when_the_backend_sends_nothing(self):
        with patch(
            "apps.authn.services.email.transport.EmailMultiAlternatives.send",
            return_value=0,
        ):
            self.assertFalse(
                _send_via_django_backend(recipient="a@b.com", subject="Hi", html_body="<p>Hi</p>")
            )

    @override_settings(AUTH_EMAIL_DJANGO_BACKEND_FALLBACK=True)
    @patch("apps.authn.services.email.transport._send_via_ses", return_value=False)
    def test_verification_email_falls_back(self, mock_ses):
        send_verification_email(recipient="a@b.com", code="123456", purpose="login")

        mock_ses.assert_called_once()
        self.assertEqual(len(mail.outbox), 1)
        self.assertIn("123456", mail.outbox[0].body)

    @override_settings(AUTH_EMAIL_DJANGO_BACKEND_FALLBACK=True)
    @patch("apps.authn.services.email.transport._send_via_ses", return_value=False)
    def test_notification_email_falls_back(self, mock_ses):
        sent = send_notification_email(
            recipient="a@b.com",
            subject="Notice",
            template="authn/email/email_claim_notification.html",
            context={},
        )

        self.assertTrue(sent)
        mock_ses.assert_called_once()
        self.assertEqual(len(mail.outbox), 1)

    @override_settings(AUTH_EMAIL_DJANGO_BACKEND_FALLBACK=True)
    @patch("apps.authn.services.email.transport._send_via_ses", return_value=False)
    def test_admin_invitation_email_falls_back(self, mock_ses):
        send_admin_invitation_email(invitation=admin_invitation())

        mock_ses.assert_called_once()
        self.assertEqual(len(mail.outbox), 1)
        self.assertEqual(mail.outbox[0].to, ["new-admin@example.com"])
