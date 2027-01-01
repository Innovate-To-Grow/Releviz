from unittest.mock import Mock, patch

from django.contrib.admin.sites import AdminSite
from django.test import RequestFactory, TestCase
from unfold.enums import ActionVariant

from apps.mail.admin import EmailProviderConfigAdmin, TestEmailForm
from apps.mail.models import EmailMessageLog, EmailProviderConfig
from apps.mail.services import EmailDeliveryError


class AdminDeliveryTests(TestCase):
    def test_test_email_form_defaults_to_active_provider_sender(self):
        config = EmailProviderConfig.objects.create(from_email="sender@example.com")

        form = TestEmailForm()

        self.assertEqual(form.fields["recipient"].initial, config.from_email)
        self.assertIn("w-full", form.fields["recipient"].widget.attrs["class"])

    def test_test_email_action_opens_a_dedicated_dark_mode_safe_page(self):
        model_admin = EmailProviderConfigAdmin(EmailProviderConfig, AdminSite())

        action_config = model_admin.get_unfold_action("send_test_email")

        self.assertIsNone(action_config.dialog)
        self.assertEqual(action_config.variant, ActionVariant.DEFAULT)

    def test_admin_test_email_action_updates_test_status(self):
        config = EmailProviderConfig.objects.create(from_email="sender@example.com")
        model_admin = EmailProviderConfigAdmin(EmailProviderConfig, AdminSite())
        request = RequestFactory().post(
            "/admin/mail/emailproviderconfig/send-test-email/",
            {"recipient": "recipient@example.com"},
        )
        request.user = Mock(has_perm=Mock(return_value=True))

        with patch("apps.mail.admin.configuration.send_email_message") as send_email:
            with patch.object(model_admin, "message_user") as message_user:
                response = model_admin.send_test_email(request)

        self.assertEqual(response.status_code, 302)
        send_email.assert_called_once_with(
            subject="Releviz email delivery test",
            body="This is a Releviz AWS SES delivery test.",
            recipients=["recipient@example.com"],
            message_type=EmailMessageLog.MessageType.TEST,
            provider_config=config,
        )
        config.refresh_from_db()
        self.assertIsNotNone(config.last_tested_at)
        self.assertEqual(config.last_error, "")
        message_user.assert_called_once()

    def test_admin_test_email_action_records_delivery_error(self):
        config = EmailProviderConfig.objects.create(from_email="sender@example.com")
        model_admin = EmailProviderConfigAdmin(EmailProviderConfig, AdminSite())
        request = RequestFactory().post(
            "/admin/mail/emailproviderconfig/send-test-email/",
            {"recipient": "recipient@example.com"},
        )
        request.user = Mock(has_perm=Mock(return_value=True))

        with patch(
            "apps.mail.admin.configuration.send_email_message",
            side_effect=EmailDeliveryError("bad credentials"),
        ):
            with patch.object(model_admin, "message_user"):
                response = model_admin.send_test_email(request)

        self.assertEqual(response.status_code, 302)
        config.refresh_from_db()
        self.assertEqual(config.last_error, "bad credentials")
