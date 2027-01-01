from django.contrib.admin.sites import AdminSite
from django.test import TestCase

from apps.core.models import AWSCredentialConfig
from apps.mail.admin import EmailProviderConfigAdmin, EmailProviderConfigForm
from apps.mail.models import EmailProviderConfig
from apps.mail.services import active_provider_config


class ProviderConfigTests(TestCase):
    def test_provider_model_form_and_active_selection(self):
        first = EmailProviderConfig.objects.create(
            name="First",
            from_email="first@example.com",
        )
        second = EmailProviderConfig.objects.create(
            name="Second",
            from_email="second@example.com",
        )
        inactive = EmailProviderConfig.objects.create(
            name="Inactive",
            is_active=False,
            from_email="inactive@example.com",
        )
        first.refresh_from_db()
        self.assertFalse(first.is_active)
        self.assertIn("inactive", str(inactive))
        self.assertEqual(active_provider_config(), second)
        self.assertIn("active", str(second))

        form = EmailProviderConfigForm(
            data={
                "name": "Updated",
                "is_active": "on",
                "from_email": "updated@example.com",
                "reply_to_email": "reply@example.com",
            },
            instance=second,
        )
        self.assertTrue(form.is_valid(), form.errors)
        updated = form.save()
        self.assertEqual(updated.from_email, "updated@example.com")
        self.assertEqual(updated.reply_to_email, "reply@example.com")

    def test_admin_displays_only_active_aws_credentials(self):
        inactive = AWSCredentialConfig.objects.create(
            name="Inactive credentials",
            access_key_id="AKIAINACTIVE1234",
            default_region="us-west-1",
        )
        active = AWSCredentialConfig.objects.create(
            name="Production AWS",
            is_active=True,
            access_key_id="AKIAACTIVE5678",
            default_region="us-east-2",
        )
        active.set_secret_access_key("test-secret")
        active.save()
        model_admin = EmailProviderConfigAdmin(EmailProviderConfig, AdminSite())

        rendered = str(model_admin.active_aws_credentials(None))

        self.assertIn("Production AWS", rendered)
        self.assertIn("•••• 5678", rendered)
        self.assertIn("us-east-2", rendered)
        self.assertIn("Configured", rendered)
        self.assertNotIn(inactive.name, rendered)
        self.assertNotIn(active.access_key_id, rendered)

    def test_admin_explains_when_no_aws_credentials_are_active(self):
        AWSCredentialConfig.objects.create(
            name="Inactive credentials",
            access_key_id="AKIAINACTIVE1234",
        )
        model_admin = EmailProviderConfigAdmin(EmailProviderConfig, AdminSite())

        rendered = str(model_admin.active_aws_credentials(None))

        self.assertIn("No active AWS Credentials", rendered)
        self.assertIn("Open AWS Credentials", rendered)
