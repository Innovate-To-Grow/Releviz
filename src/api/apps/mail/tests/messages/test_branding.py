from cryptography.fernet import Fernet
from django.core import mail
from django.test import TestCase, override_settings

from apps.mail.messages.email_templates import brand_site_url, render_branded_email
from apps.mail.messages.transport import _message
from apps.mail.models import EmailMessageLog
from apps.mail.services import send_email_message


class BrandingTests(TestCase):
    @override_settings(FRONTEND_URL="https://releviz.com")
    def test_branded_email_template_uses_public_logo_and_escapes_content(self):
        html = render_branded_email(
            title="Branded message",
            paragraphs=("Safe <script>alert('no')</script>",),
            details=(("Event", "Planning & review"),),
            code="123456",
            cta_label="Open Releviz",
            cta_url="https://releviz.com/dashboard",
        )

        self.assertEqual(brand_site_url(), "https://releviz.com")
        self.assertIn('src="https://releviz.com/brand/releviz-logo.png"', html)
        self.assertIn("123456", html)
        self.assertIn("https://releviz.com/dashboard", html)
        self.assertNotIn("<script>", html)
        self.assertIn("&lt;script&gt;", html)

    @override_settings(FRONTEND_URL="https://releviz.com")
    def test_plain_email_automatically_receives_branded_html_fallback(self):
        send_email_message(
            subject="Fallback message",
            body="Plain text remains available.",
            recipients=["fallback@example.com"],
            message_type=EmailMessageLog.MessageType.TEST,
        )

        message = mail.outbox[-1]
        self.assertEqual(message.body, "Plain text remains available.")
        self.assertEqual(message.alternatives[0].mimetype, "text/html")
        self.assertIn("https://releviz.com/brand/releviz-logo.png", message.alternatives[0].content)
        self.assertIn("Plain text remains available.", message.alternatives[0].content)

    def test_message_builder_supports_plain_text_only(self):
        message = _message(
            subject="Plain message",
            body="Plain text only.",
            recipients=["plain@example.com"],
            from_email="no-reply@releviz.com",
        )

        self.assertEqual(message.body, "Plain text only.")
        self.assertEqual(message.alternatives, [])

    def test_crypto_uses_raw_and_derived_keys_and_rejects_bad_tokens(self):
        from apps.core.services.aws.crypto import decrypt_secret, encrypt_secret

        raw_key = Fernet.generate_key().decode("ascii")
        with override_settings(FIELD_ENCRYPTION_KEY=raw_key):
            encrypted = encrypt_secret("ses-secret")
            self.assertNotEqual(encrypted, "ses-secret")
            self.assertEqual(decrypt_secret(encrypted), "ses-secret")

        with override_settings(FIELD_ENCRYPTION_KEY="plain development key"):
            encrypted = encrypt_secret("derived-secret")
            self.assertEqual(decrypt_secret(encrypted), "derived-secret")
        self.assertEqual(decrypt_secret("not-a-fernet-token"), "")
        self.assertEqual(encrypt_secret(""), "")
