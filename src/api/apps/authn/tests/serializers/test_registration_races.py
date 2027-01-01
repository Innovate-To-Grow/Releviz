from __future__ import annotations

from unittest.mock import patch

from django.db import IntegrityError
from django.test import TestCase
from rest_framework import serializers

from apps.authn.models import Member


class RegisterSerializerRaceTests(TestCase):
    def _data(self, email="race@example.com"):
        return {
            "email": email,
            "password": "encpw",
            "password_confirm": "encpw",
            "first_name": "Race",
            "last_name": "Winner",
            "organization": "Org",
        }

    def test_claim_none_pending_exists_uses_pending(self):
        """Claim returns None but a pending member exists -> reuse it."""
        from apps.authn.serializers.auth.register import RegisterSerializer

        pending = Member.objects.create_user(first_name="", last_name="", is_active=False)

        serializer = RegisterSerializer(data=self._data())
        serializer.initial_data  # noqa: B018 - ensure data attached
        with (
            patch(
                "apps.authn.serializers.auth.register.decrypt_password_pair",
                return_value="plain123",
            ),
            patch(
                "apps.authn.serializers.auth.register.get_pending_registration_member",
                return_value=None,
            ),
            patch(
                "apps.authn.serializers.auth.register.registration_email_conflicts",
                return_value=False,
            ),
        ):
            self.assertTrue(serializer.is_valid(), serializer.errors)

        with (
            patch(
                "apps.authn.serializers.auth.register.claim_unclaimed_contact_email",
                return_value=None,
            ),
            patch(
                "apps.authn.serializers.auth.register.get_pending_registration_member",
                return_value=pending,
            ),
            patch("apps.authn.serializers.auth.register.issue_email_challenge"),
        ):
            member = serializer.save()

        self.assertEqual(member.pk, pending.pk)
        self.assertEqual(member.first_name, "Race")

    def test_claim_none_integrity_error_pending_appears(self):
        """ContactEmail.create IntegrityError, pending then found -> reuse."""
        from apps.authn.serializers.auth.register import RegisterSerializer

        pending = Member.objects.create_user(first_name="", last_name="", is_active=False)

        serializer = RegisterSerializer(data=self._data("race2@example.com"))
        with (
            patch(
                "apps.authn.serializers.auth.register.decrypt_password_pair",
                return_value="plain123",
            ),
            patch(
                "apps.authn.serializers.auth.register.get_pending_registration_member",
                return_value=None,
            ),
            patch(
                "apps.authn.serializers.auth.register.registration_email_conflicts",
                return_value=False,
            ),
        ):
            self.assertTrue(serializer.is_valid(), serializer.errors)

        with (
            patch(
                "apps.authn.serializers.auth.register.claim_unclaimed_contact_email",
                return_value=None,
            ),
            patch(
                "apps.authn.serializers.auth.register.get_pending_registration_member",
                side_effect=[None, pending],
            ),
            patch(
                "apps.authn.models.ContactEmail.objects.create", side_effect=IntegrityError("dup")
            ),
            patch("apps.authn.serializers.auth.register.issue_email_challenge"),
        ):
            member = serializer.save()

        self.assertEqual(member.pk, pending.pk)

    def test_claim_none_integrity_error_no_pending_raises(self):
        """IntegrityError and still no pending -> ValidationError."""
        from apps.authn.serializers.auth.register import RegisterSerializer

        serializer = RegisterSerializer(data=self._data("race3@example.com"))
        with (
            patch(
                "apps.authn.serializers.auth.register.decrypt_password_pair",
                return_value="plain123",
            ),
            patch(
                "apps.authn.serializers.auth.register.get_pending_registration_member",
                return_value=None,
            ),
            patch(
                "apps.authn.serializers.auth.register.registration_email_conflicts",
                return_value=False,
            ),
        ):
            self.assertTrue(serializer.is_valid(), serializer.errors)

        with (
            patch(
                "apps.authn.serializers.auth.register.claim_unclaimed_contact_email",
                return_value=None,
            ),
            patch(
                "apps.authn.serializers.auth.register.get_pending_registration_member",
                side_effect=[None, None],
            ),
            patch(
                "apps.authn.models.ContactEmail.objects.create", side_effect=IntegrityError("dup")
            ),
            patch("apps.authn.serializers.auth.register.issue_email_challenge"),
        ):
            with self.assertRaises(serializers.ValidationError):
                serializer.save()
