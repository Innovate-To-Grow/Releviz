from unittest.mock import patch

from django.test import TestCase, override_settings
from rest_framework import serializers

from apps.authn.serializers.auth.credentials import decrypt_field, decrypt_password_pair


class DecryptFieldTests(TestCase):
    def test_plaintext_passthrough_when_not_required(self):
        self.assertEqual(decrypt_field("plaintext"), "plaintext")

    @override_settings(REQUIRE_ENCRYPTED_PASSWORDS=True)
    def test_plaintext_rejected_when_required(self):
        with self.assertRaises(serializers.ValidationError):
            decrypt_field("plaintext")

    def test_encrypted_value_decrypt_failure_raises(self):
        # A value that *looks* encrypted (long base64) but cannot be decrypted.
        import base64

        fake = base64.b64encode(b"\x00" * 256).decode()
        with patch(
            "apps.authn.serializers.auth.credentials.is_encrypted_password", return_value=True
        ):
            with self.assertRaises(serializers.ValidationError):
                decrypt_field(fake)


class DecryptPasswordPairTests(TestCase):
    def test_password_decrypt_error_wrapped(self):
        with patch(
            "apps.authn.serializers.auth.credentials.decrypt_field",
            side_effect=serializers.ValidationError("x"),
        ):
            with self.assertRaises(serializers.ValidationError):
                decrypt_password_pair({"new_password": "a", "new_password_confirm": "b"})

    def test_confirm_decrypt_error_wrapped(self):
        calls = []

        def fake_decrypt(value, key_id=None):
            calls.append(value)
            if value == "confirmval":
                raise serializers.ValidationError("bad confirm")
            return value

        with patch(
            "apps.authn.serializers.auth.credentials.decrypt_field", side_effect=fake_decrypt
        ):
            with self.assertRaises(serializers.ValidationError):
                decrypt_password_pair(
                    {"new_password": "GoodPass123!", "new_password_confirm": "confirmval"}
                )

    def test_too_short_password_rejected(self):
        with self.assertRaises(serializers.ValidationError):
            decrypt_password_pair({"new_password": "short", "new_password_confirm": "short"})

    def test_password_validation_failure_rejected(self):
        # "password" fails Django's common-password validator.
        with self.assertRaises(serializers.ValidationError):
            decrypt_password_pair({"new_password": "password", "new_password_confirm": "password"})

    def test_mismatched_passwords_rejected(self):
        with self.assertRaises(serializers.ValidationError):
            decrypt_password_pair(
                {"new_password": "StrongPass123!", "new_password_confirm": "DifferentPass123!"}
            )
