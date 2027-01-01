from __future__ import annotations

from types import SimpleNamespace
from unittest.mock import patch

from django.core.exceptions import ValidationError as DjangoValidationError
from django.test import TestCase
from rest_framework import serializers

from apps.authn.models import EmailAuthChallenge, Member
from apps.authn.tests.support.members import member_with_optional_contact


class SerializerBranchTests(TestCase):
    def test_profile_update_subscription_without_primary_is_a_noop(self):
        from apps.authn.serializers.account.profile import ProfileSerializer

        member = member_with_optional_contact(first_name="Before")
        result = ProfileSerializer().update(
            member, {"email_subscribe": False, "first_name": "After"}
        )
        self.assertEqual(result.first_name, "After")

    def test_register_create_wraps_django_password_validation_error(self):
        from apps.authn.serializers.auth.register import RegisterSerializer

        serializer = RegisterSerializer()
        with patch(
            "apps.authn.serializers.auth.register.validate_password",
            side_effect=DjangoValidationError(["rejected"]),
        ):
            with self.assertRaises(serializers.ValidationError) as raised:
                serializer.create(
                    {
                        "email": "new@example.com",
                        "_decrypted_password": "StrongPass123!",
                        "first_name": "New",
                        "last_name": "Member",
                    }
                )
        self.assertIn("password", raised.exception.detail)

    def test_temporary_event_identity_requires_event_and_active_member(self):
        from apps.authn.serializers.email_code.registration import (
            _event_registration_temporary_member,
        )

        member = member_with_optional_contact(
            email="temporary@example.com",
            verified=False,
            access_level=Member.AccessLevel.TEMPORARY,
            is_active=True,
        )
        self.assertEqual(
            _event_registration_temporary_member(email="temporary@example.com", event_code=""),
            (True, None),
        )
        member.is_active = False
        member.save(update_fields=["is_active"])
        self.assertEqual(
            _event_registration_temporary_member(
                email="temporary@example.com", event_code="event-code"
            ),
            (True, None),
        )

    def test_login_code_request_for_unknown_email_keeps_generic_response(self):
        from apps.authn.serializers.email_code.registration import LoginCodeRequestSerializer

        serializer = LoginCodeRequestSerializer()
        serializer._validated_data = {"email": "unknown@example.com"}
        with (
            patch(
                "apps.authn.serializers.email_code.registration.resolve_auth_email",
                return_value=None,
            ),
            patch("apps.authn.serializers.email_code.registration.issue_email_challenge") as issue,
        ):
            result = serializer.save()
        issue.assert_not_called()
        self.assertIn("eligible account", result["message"])

    def test_unified_verify_without_callback_sets_challenge_and_flow(self):
        from apps.authn.serializers.email_code.auth import UnifiedEmailAuthVerifySerializer

        challenge = SimpleNamespace(purpose=EmailAuthChallenge.Purpose.REGISTER)
        serializer = UnifiedEmailAuthVerifySerializer()
        serializer.context.clear()
        with patch(
            "apps.authn.serializers.email_code.auth.verify_email_code_for_purposes",
            return_value=challenge,
        ):
            result = serializer.validate({"email": "user@example.com", "code": "123456"})
        self.assertIs(result["challenge"], challenge)
        self.assertEqual(result["flow"], "register")

    def test_base_code_verify_without_callback_sets_member(self):
        from apps.authn.serializers.email_code.base import BaseCodeVerifySerializer

        member = member_with_optional_contact()
        challenge = SimpleNamespace(member=member)
        serializer = BaseCodeVerifySerializer()
        serializer.purpose = EmailAuthChallenge.Purpose.LOGIN
        with patch(
            "apps.authn.serializers.email_code.base.verify_email_code",
            return_value=challenge,
        ):
            result = serializer.validate({"email": "user@example.com", "code": "123456"})
        self.assertIs(result["challenge"], challenge)
        self.assertIs(result["member"], member)

    def test_password_reset_verify_handles_unknown_identity_and_invalid_code(self):
        from apps.authn.serializers.email_code.passwords import PasswordResetVerifySerializer

        serializer = PasswordResetVerifySerializer()
        with patch(
            "apps.authn.serializers.email_code.passwords.resolve_login_identifier",
            return_value=None,
        ):
            with self.assertRaises(serializers.ValidationError):
                serializer.validate({"identifier": "unknown", "code": "123456"})

        member = member_with_optional_contact()
        resolved = SimpleNamespace(email="user@example.com", member=member)
        with (
            patch(
                "apps.authn.serializers.email_code.passwords.resolve_login_identifier",
                return_value=resolved,
            ),
            patch(
                "apps.authn.serializers.email_code.passwords.verify_email_code_and_mint_token",
                side_effect=__import__(
                    "apps.authn.services.email.challenges",
                    fromlist=["AuthChallengeInvalid"],
                ).AuthChallengeInvalid("bad"),
            ),
        ):
            with self.assertRaises(serializers.ValidationError):
                serializer.validate({"identifier": "user@example.com", "code": "123456"})

    def test_delete_account_verify_rejects_challenge_for_another_member(self):
        from apps.authn.serializers.email_code.deletion import DeleteAccountCodeVerifySerializer

        member = member_with_optional_contact(email="member@example.com", is_active=True)
        other = member_with_optional_contact()
        serializer = DeleteAccountCodeVerifySerializer(
            context={"request": SimpleNamespace(user=member)}
        )
        with patch(
            "apps.authn.serializers.email_code.deletion.verify_email_code_and_mint_token",
            return_value=(SimpleNamespace(member=other), "token"),
        ):
            with self.assertRaises(serializers.ValidationError):
                serializer.validate({"code": "123456"})
