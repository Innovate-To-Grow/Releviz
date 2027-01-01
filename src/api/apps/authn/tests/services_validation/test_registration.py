from __future__ import annotations

from unittest.mock import patch

from django.test import TestCase
from rest_framework import serializers

from apps.authn.models import ContactEmail, Member
from apps.authn.tests.support.members import member_with_optional_contact


class RegistrationServiceBranchTests(TestCase):
    def _data(self, **overrides):
        data = {
            "email": "new@example.com",
            "password": "StrongPass123!",
            "password_confirm": "StrongPass123!",
            "first_name": "First",
            "last_name": "Last",
        }
        data.update(overrides)
        return data

    def test_password_pair_validation_and_name_validation(self):
        from apps.authn.services.members import register

        with patch.object(register, "decrypt_password", side_effect=lambda value, _key: value):
            self.assertEqual(
                register.validate_password_pair({"password": "StrongPass123!", "key_id": ""}),
                "StrongPass123!",
            )
            with self.assertRaises(serializers.ValidationError):
                register.validate_password_pair(
                    {
                        "password": "StrongPass123!",
                        "password_confirm": "DifferentPass123!",
                        "key_id": "",
                    }
                )
            with self.assertRaises(serializers.ValidationError):
                register.validate_password_pair(
                    {"password": "short", "password_confirm": "short", "key_id": ""}
                )
            with self.assertRaises(serializers.ValidationError):
                register.validated_registration_details(self._data(first_name="", firstName=""))
            with self.assertRaises(serializers.ValidationError):
                register.validated_registration_details(self._data(last_name="", lastName=""))
            details = register.validated_registration_details(
                self._data(first_name="", firstName="Camel", last_name="", lastName="Case")
            )
        self.assertEqual(details["first_name"], "Camel")
        self.assertEqual(details["last_name"], "Case")

    def test_start_registration_requires_email_and_creates_new_member(self):
        from apps.authn.services.members import register

        with patch.object(register, "decrypt_password", side_effect=lambda value, _key: value):
            with self.assertRaises(serializers.ValidationError):
                register.start_registration(self._data(email=""))
            with patch.object(register, "issue_email_challenge") as issue:
                member = register.start_registration(self._data())
        self.assertFalse(member.is_active)
        self.assertEqual(member.first_name, "First")
        self.assertTrue(ContactEmail.objects.filter(member=member, email_type="primary").exists())
        issue.assert_called_once()

    def test_start_registration_rejects_common_password_without_writing_member(self):
        from apps.authn.services.members import register

        with (
            patch.object(register, "decrypt_password", side_effect=lambda value, _key: value),
            self.assertRaises(serializers.ValidationError) as raised,
        ):
            register.start_registration(
                self._data(password="password", password_confirm="password")
            )

        self.assertIn("password", raised.exception.detail)
        self.assertFalse(Member.objects.filter(email="new@example.com").exists())
        self.assertFalse(ContactEmail.objects.filter(email_address="new@example.com").exists())

    def test_start_registration_updates_existing_unverified_member(self):
        from apps.authn.services.members import register

        member = member_with_optional_contact(
            email="existing@example.com",
            verified=False,
            first_name="Old",
            is_active=True,
        )
        with (
            patch.object(register, "decrypt_password", side_effect=lambda value, _key: value),
            patch.object(register, "issue_email_challenge"),
        ):
            result = register.start_registration(self._data(email="existing@example.com"))
        self.assertEqual(result.pk, member.pk)
        self.assertFalse(result.is_active)
        self.assertEqual(result.first_name, "First")

    def test_temporary_upgrade_rejects_invalid_and_mismatched_ids_then_accepts_match(self):
        from apps.authn.services.members import register

        member = member_with_optional_contact(
            email="temp@example.com",
            verified=False,
            is_active=True,
            access_level="temporary",
            first_name="Temp",
        )
        with patch.object(register, "decrypt_password", side_effect=lambda value, _key: value):
            with self.assertRaises(serializers.ValidationError):
                register.start_registration(
                    self._data(email="temp@example.com"),
                    _temporary_upgrade_member_id="not-a-uuid",
                )
            with self.assertRaises(serializers.ValidationError):
                register.start_registration(
                    self._data(email="missing@example.com"),
                    _temporary_upgrade_member_id=member.pk,
                )
            with self.assertRaises(serializers.ValidationError):
                register.start_registration(
                    self._data(email="temp@example.com"),
                    _temporary_upgrade_member_id=__import__("uuid").uuid4(),
                )
            with patch.object(register, "issue_email_challenge") as issue:
                result = register.start_registration(
                    self._data(email="temp@example.com"),
                    _temporary_upgrade_member_id=member.pk,
                )
        self.assertEqual(result.pk, member.pk)
        self.assertTrue(result.is_active)
        self.assertEqual(
            issue.call_args.kwargs["scope_key"], register.TEMP_SESSION_REGISTRATION_SCOPE
        )
        # The details are held back until the emailed code is verified.
        member.refresh_from_db()
        self.assertEqual(member.first_name, "Temp")
        self.assertTrue(member.check_password("StrongPass123!"))

        full_member = member_with_optional_contact(
            email="not-temporary@example.com",
            verified=False,
            is_active=True,
        )
        with patch.object(register, "decrypt_password", side_effect=lambda value, _key: value):
            with self.assertRaises(serializers.ValidationError):
                register.start_registration(
                    self._data(email="not-temporary@example.com"),
                    _temporary_upgrade_member_id=full_member.pk,
                )

    def test_verified_contact_and_delivery_failure_are_propagated(self):
        from apps.authn.services.email.challenges import AuthChallengeDeliveryError
        from apps.authn.services.members import register

        member_with_optional_contact(email="taken@example.com", verified=True)
        with patch.object(register, "decrypt_password", side_effect=lambda value, _key: value):
            with self.assertRaises(serializers.ValidationError):
                register.start_registration(self._data(email="taken@example.com"))
            with (
                patch.object(
                    register,
                    "issue_email_challenge",
                    side_effect=AuthChallengeDeliveryError("down"),
                ),
                self.assertRaises(AuthChallengeDeliveryError),
            ):
                register.start_registration(self._data(email="delivery@example.com"))
