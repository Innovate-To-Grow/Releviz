from unittest.mock import patch

from django.test import TestCase

from apps.authn.services.email.send_email import (
    send_admin_invitation_email,
    send_notification_email,
)
from apps.authn.services.email.transport import _send_via_ses
from apps.authn.tests.services_messages.invitations import admin_invitation


class SendNotificationEmailTests(TestCase):
    @patch("apps.authn.services.email.transport._send_via_ses", return_value=True)
    def test_notification_sent_via_ses(self, mock_ses):
        send_notification_email(
            recipient="owner@example.com",
            subject="Security notice",
            template="authn/email/email_claim_notification.html",
            context={"account_url": "https://example.com/account"},
        )
        mock_ses.assert_called_once()

    @patch("apps.authn.services.email.transport._send_via_ses", return_value=False)
    def test_notification_logs_when_send_fails(self, mock_ses):
        # Should NOT raise — notification failures are swallowed (logged).
        send_notification_email(
            recipient="owner@example.com",
            subject="Security notice",
            template="authn/email/email_claim_notification.html",
            context={"account_url": ""},
        )
        mock_ses.assert_called_once()


class SendViaSesCredentialErrorTests(TestCase):
    @patch("apps.authn.services.email.transport.resolve_aws_credentials")
    def test_returns_false_when_credentials_missing(self, mock_resolve):
        from apps.core.services.aws.credentials import AwsCredentialsError

        mock_resolve.side_effect = AwsCredentialsError("no creds")
        result = _send_via_ses(
            source_address="Test <test@example.com>",
            recipient="a@b.com",
            subject="Hi",
            html_body="<p>Hi</p>",
        )
        self.assertFalse(result)


class SendAdminInvitationEmailTests(TestCase):
    """Tests for the admin invitation email flow."""

    @patch("apps.authn.services.email.transport._send_via_ses", return_value=False)
    def test_ses_failure_raises(self, mock_ses):
        invitation = admin_invitation()

        with self.assertRaises(RuntimeError):
            send_admin_invitation_email(invitation=invitation)

        mock_ses.assert_called_once()

    @patch("apps.authn.services.email.transport._send_via_ses", return_value=True)
    def test_ses_success_sends_invitation(self, mock_ses):
        send_admin_invitation_email(invitation=admin_invitation())

        mock_ses.assert_called_once()
