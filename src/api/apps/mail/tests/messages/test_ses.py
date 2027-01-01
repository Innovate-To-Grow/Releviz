import sys
from types import SimpleNamespace
from unittest.mock import Mock, patch

from django.test import TestCase, override_settings

from apps.core.services.aws.provider_outcomes import NO_PROVIDER_RETRIES
from apps.mail.models import EmailMessageLog, EmailProviderConfig
from apps.mail.services import EmailDeliveryError, send_email_message


class SesTests(TestCase):
    def test_ses_provider_success_and_configuration_errors(self):
        from apps.core.services.aws.credentials import AwsCredentials

        config = EmailProviderConfig.objects.create(
            from_email="sender@example.com",
            reply_to_email="reply@example.com",
        )

        mock_creds = AwsCredentials(
            access_key_id="AKIASES",
            secret_access_key="secret",
            region="us-east-2",
        )
        with override_settings(USE_SES_EMAIL_PROVIDER=True):
            ses_client = Mock()
            ses_client.send_raw_email.return_value = {"MessageId": "ses-123"}
            fake_boto3 = SimpleNamespace(client=Mock(return_value=ses_client))
            before_provider_call = Mock()
            with patch.dict(sys.modules, {"boto3": fake_boto3}):
                with patch(
                    "apps.core.services.aws.credentials.resolve_aws_credentials",
                    return_value=mock_creds,
                ):
                    message_id = send_email_message(
                        subject="SES",
                        body="Body",
                        recipients=["ses@example.com"],
                        message_type=EmailMessageLog.MessageType.TEST,
                        provider_config=config,
                        before_provider_call=before_provider_call,
                    )
        self.assertEqual(message_id, "ses-123")
        before_provider_call.assert_called_once_with()
        fake_boto3.client.assert_called_once_with(
            "ses",
            region_name="us-east-2",
            aws_access_key_id="AKIASES",
            aws_secret_access_key="secret",
            config=NO_PROVIDER_RETRIES,
        )
        self.assertEqual(
            EmailMessageLog.objects.get(recipient="ses@example.com").provider_message_id,
            "ses-123",
        )

        ses_client.send_raw_email.side_effect = TimeoutError("SES response lost")
        with override_settings(USE_SES_EMAIL_PROVIDER=True):
            with (
                patch.dict(sys.modules, {"boto3": fake_boto3}),
                patch(
                    "apps.core.services.aws.credentials.resolve_aws_credentials",
                    return_value=mock_creds,
                ),
                self.assertRaises(EmailDeliveryError) as raised,
            ):
                send_email_message(
                    subject="Uncertain SES",
                    body="Body",
                    recipients=["uncertain-ses@example.com"],
                    message_type=EmailMessageLog.MessageType.TEST,
                    provider_config=config,
                )
        self.assertEqual(raised.exception.outcome, "uncertain")

        # Test credential error when resolve_aws_credentials raises
        from apps.core.services.aws.credentials import AwsCredentialsError

        with override_settings(USE_SES_EMAIL_PROVIDER=True):
            with patch(
                "apps.core.services.aws.credentials.resolve_aws_credentials",
                side_effect=AwsCredentialsError("not configured"),
            ):
                with self.assertRaisesMessage(
                    EmailDeliveryError, "AWS SES credentials are not configured"
                ):
                    send_email_message(
                        subject="Bad SES",
                        body="Body",
                        recipients=["bad-ses@example.com"],
                        message_type=EmailMessageLog.MessageType.TEST,
                        provider_config=config,
                    )

        # Test no active email provider config
        EmailProviderConfig.objects.update(is_active=False)
        with override_settings(USE_SES_EMAIL_PROVIDER=True):
            with patch(
                "apps.core.services.aws.credentials.resolve_aws_credentials",
                return_value=mock_creds,
            ):
                with self.assertRaisesMessage(
                    EmailDeliveryError, "No active AWS SES email provider"
                ):
                    send_email_message(
                        subject="No config",
                        body="Body",
                        recipients=["missing-config@example.com"],
                        message_type=EmailMessageLog.MessageType.TEST,
                    )
