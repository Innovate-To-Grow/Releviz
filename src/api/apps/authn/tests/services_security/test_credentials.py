from unittest.mock import patch

from django.db import IntegrityError, transaction
from django.test import TestCase

from apps.authn.models import RSAKeypair
from apps.authn.services.security.rsa_manager import (
    RSADecryptionError,
    decrypt_password,
    get_or_create_auth_keypair,
)
from apps.authn.services.verification.policy import _random_code


class RandomCodeTests(TestCase):
    def test_random_code_is_six_digits(self):
        code = _random_code()
        self.assertEqual(len(code), 6)
        self.assertTrue(code.isdigit())


class RsaManagerEdgeTests(TestCase):
    def setUp(self):
        RSAKeypair.objects.all().delete()

    def test_decrypt_with_unknown_key_id_fails_closed(self):
        get_or_create_auth_keypair()
        with self.assertRaisesMessage(RSADecryptionError, "Unknown RSA key identifier"):
            decrypt_password(
                "bm90LXZhbGlkLWVuY3J5cHRlZA==", key_id="00000000-0000-0000-0000-000000000000"
            )

    def test_database_rejects_duplicate_active_key_name(self):
        from apps.authn.services.security.rsa_manager import AUTH_KEY_NAME

        RSAKeypair.objects.create(name=AUTH_KEY_NAME, is_active=True)
        with self.assertRaises(IntegrityError), transaction.atomic():
            RSAKeypair.objects.create(name=AUTH_KEY_NAME, is_active=True)

    @patch("apps.authn.services.security.rsa_manager.rotate_auth_keypair")
    def test_get_or_create_rotates_stale_key(self, mock_rotate):
        from datetime import timedelta

        from django.utils import timezone

        from apps.authn.services.security.rsa_manager import AUTH_KEY_NAME

        keypair = RSAKeypair.objects.create(name=AUTH_KEY_NAME, is_active=True)
        RSAKeypair.objects.filter(pk=keypair.pk).update(
            created_at=timezone.now() - timedelta(days=2)
        )
        get_or_create_auth_keypair()
        mock_rotate.assert_called_once()
