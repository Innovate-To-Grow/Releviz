"""Tests for authn.services.email.send_email."""

from unittest.mock import patch

from django.test import TestCase, override_settings

from apps.authn.services.email.transport import _send_via_ses
from apps.core.services.aws.provider_outcomes import (
    PROVIDER_OUTCOME_TRANSIENT,
    ProviderDeliveryError,
)
from apps.mail.models import EmailProviderConfig


class SendViaSesTests(TestCase):
    """Tests for the SES sending path."""

    def test_returns_false_when_source_address_is_empty(self):
        result = _send_via_ses(
            source_address="", recipient="a@b.com", subject="Hi", html_body="<p>Hi</p>"
        )
        self.assertFalse(result)

    @override_settings(PRINT_EMAILS_TO_TERMINAL=True)
    def test_terminal_print_mode_prints_and_skips_ses(self):
        with patch("apps.mail.messages.terminal_output.print") as print_mock:
            result = _send_via_ses(
                source_address="Test <test@example.com>",
                recipient="a@b.com",
                subject="Hi",
                html_body="<p>Code 123456</p>",
            )

        self.assertTrue(result)
        rendered = "\n".join(call.args[0] for call in print_mock.call_args_list)
        self.assertIn("Hi", rendered)
        self.assertIn("a@b.com", rendered)
        self.assertIn("Test <test@example.com>", rendered)
        self.assertIn("Code 123456", rendered)

    @patch("apps.authn.services.email.transport.resolve_aws_credentials")
    @patch("apps.authn.services.email.transport.boto3")
    def test_returns_true_on_success(self, mock_boto3, mock_resolve):
        from apps.core.services.aws.credentials import AwsCredentials

        mock_resolve.return_value = AwsCredentials(
            access_key_id="k", secret_access_key="s", region="us-west-2"
        )
        result = _send_via_ses(
            source_address="Test <test@example.com>",
            recipient="a@b.com",
            subject="Hi",
            html_body="<p>Hi</p>",
        )
        self.assertTrue(result)
        mock_boto3.client.return_value.send_email.assert_called_once()
        self.assertEqual(
            mock_boto3.client.call_args.kwargs["config"].retries["total_max_attempts"],
            1,
        )

    @patch("apps.authn.services.email.transport.resolve_aws_credentials")
    @patch("apps.authn.services.email.transport.boto3")
    def test_uses_active_email_provider_as_source(self, mock_boto3, mock_resolve):
        from apps.core.services.aws.credentials import AwsCredentials

        EmailProviderConfig.objects.create(
            name="Default",
            is_active=True,
            from_email="no-reply@releviz.com",
        )
        mock_resolve.return_value = AwsCredentials(
            access_key_id="k", secret_access_key="s", region="us-west-2"
        )

        result = _send_via_ses(
            recipient="a@b.com",
            subject="Hi",
            html_body="<p>Hi</p>",
        )

        self.assertTrue(result)
        self.assertEqual(
            mock_boto3.client.return_value.send_email.call_args.kwargs["Source"],
            "no-reply@releviz.com",
        )

    @patch("apps.authn.services.email.transport.resolve_aws_credentials")
    @patch("apps.authn.services.email.transport.boto3")
    def test_returns_false_without_active_email_provider(self, mock_boto3, mock_resolve):
        result = _send_via_ses(
            recipient="a@b.com",
            subject="Hi",
            html_body="<p>Hi</p>",
        )

        self.assertFalse(result)
        mock_resolve.assert_not_called()
        mock_boto3.client.assert_not_called()

    @patch("apps.authn.services.email.transport.resolve_aws_credentials")
    @patch("apps.authn.services.email.transport.boto3")
    def test_returns_false_on_client_error(self, mock_boto3, mock_resolve):
        from botocore.exceptions import ClientError

        from apps.core.services.aws.credentials import AwsCredentials

        mock_resolve.return_value = AwsCredentials(
            access_key_id="k", secret_access_key="s", region="us-west-2"
        )
        mock_boto3.client.return_value.send_email.side_effect = ClientError(
            {"Error": {"Code": "MessageRejected", "Message": "boom"}}, "SendEmail"
        )
        result = _send_via_ses(
            source_address="Test <test@example.com>",
            recipient="a@b.com",
            subject="Hi",
            html_body="<p>Hi</p>",
        )
        self.assertFalse(result)

    @patch("apps.authn.services.email.transport.resolve_aws_credentials")
    @patch("apps.authn.services.email.transport.boto3")
    def test_worker_mode_raises_sanitized_transient_error(self, mock_boto3, mock_resolve):
        from botocore.exceptions import ClientError

        from apps.core.services.aws.credentials import AwsCredentials

        mock_resolve.return_value = AwsCredentials(
            access_key_id="k", secret_access_key="s", region="us-west-2"
        )
        mock_boto3.client.return_value.send_email.side_effect = ClientError(
            {"Error": {"Code": "ThrottlingException", "Message": "secret detail"}},
            "SendEmail",
        )

        with self.assertRaises(ProviderDeliveryError) as raised:
            _send_via_ses(
                source_address="Test <test@example.com>",
                recipient="a@b.com",
                subject="Hi",
                html_body="<p>Hi</p>",
                raise_provider_errors=True,
            )

        self.assertEqual(raised.exception.outcome, PROVIDER_OUTCOME_TRANSIENT)
        self.assertNotIn("secret detail", str(raised.exception))
