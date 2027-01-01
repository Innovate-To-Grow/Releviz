"""Password reset and password change serializers."""

from __future__ import annotations

import logging
import uuid

from django.contrib.auth.password_validation import validate_password
from rest_framework import serializers

from apps.authn.constants import VERIFICATION_CONFIRM_INVALID, VERIFICATION_INVALID
from apps.authn.security import revoke_all_refresh_sessions
from apps.authn.serializers.auth.credentials import decrypt_password_pair
from apps.authn.services.account.auth_email import resolve_login_identifier
from apps.authn.services.email.challenges import (
    AuthChallengeInvalid,
    consume_verification_token,
    issue_email_challenge,
    verify_email_code_and_mint_token,
)

from .base import PURPOSE, PasswordVerificationSerializer

logger = logging.getLogger(__name__)


def _identifier_value(data: dict) -> str:
    """Read the login identifier from ``identifier`` (preferred) or the legacy ``email`` alias."""
    return (data.get("identifier") or data.get("email") or "").strip()


class PasswordResetRequestSerializer(serializers.Serializer):
    """Request a password-reset code by email (enumeration-safe).

    Accepts ``identifier`` (an email address); ``email`` is kept as a
    backward-compatible alias. The response is identical whether or not an
    account exists, and the channel is always email.
    """

    identifier = serializers.CharField(required=False, allow_blank=True)
    email = serializers.CharField(required=False, allow_blank=True)

    def save(self):
        # Always return an opaque ID so response shape cannot reveal whether the
        # identifier resolved.
        challenge_id = str(uuid.uuid4())
        resolved = resolve_login_identifier(
            _identifier_value(self.validated_data), require_active=True
        )
        if resolved is not None:
            issue_email_challenge(
                member=resolved.member,
                purpose=PURPOSE.PASSWORD_RESET,
                target_email=resolved.email,
            )
        return {
            "message": "If an eligible account exists, a verification code has been sent.",
            "challenge_id": challenge_id,
        }


class PasswordResetVerifySerializer(PasswordVerificationSerializer):
    """Verify a password-reset code and mint a verification token."""

    identifier = serializers.CharField(required=False, allow_blank=True)
    email = serializers.CharField(required=False, allow_blank=True)
    code = serializers.CharField(required=True, min_length=6, max_length=6)
    challenge_id = serializers.UUIDField(required=False)

    def validate(self, attrs: dict) -> dict:
        resolved = resolve_login_identifier(_identifier_value(attrs), require_active=True)
        if resolved is None:
            raise serializers.ValidationError({"detail": VERIFICATION_INVALID})

        try:
            _, attrs["verification_token"] = verify_email_code_and_mint_token(
                purpose=PURPOSE.PASSWORD_RESET,
                target_email=resolved.email,
                code=attrs["code"],
                member=resolved.member,
            )
        except AuthChallengeInvalid:
            raise serializers.ValidationError({"detail": VERIFICATION_INVALID}) from None
        return attrs


class PasswordResetConfirmSerializer(serializers.Serializer):
    identifier = serializers.CharField(required=False, allow_blank=True)
    email = serializers.CharField(required=False, allow_blank=True)
    verification_token = serializers.CharField(required=True)
    new_password = serializers.CharField(write_only=True, required=True)
    new_password_confirm = serializers.CharField(write_only=True, required=True)
    key_id = serializers.CharField(required=False, allow_blank=True)

    def validate(self, attrs: dict) -> dict:
        resolved = resolve_login_identifier(_identifier_value(attrs), require_active=True)
        if resolved is None:
            raise serializers.ValidationError({"detail": VERIFICATION_CONFIRM_INVALID})
        attrs["resolved_member"] = resolved.member
        attrs["decrypted_new_password"] = decrypt_password_pair(attrs, user=resolved.member)
        return attrs

    def save(self):
        new_password = self.validated_data["decrypted_new_password"]
        resolved_member = self.validated_data["resolved_member"]
        validate_password(new_password, user=resolved_member)
        try:
            challenge = consume_verification_token(
                purpose=PURPOSE.PASSWORD_RESET,
                verification_token=self.validated_data["verification_token"],
                member=resolved_member,
            )
        except AuthChallengeInvalid:
            raise serializers.ValidationError({"detail": VERIFICATION_CONFIRM_INVALID}) from None
        member = challenge.member
        member.set_password(new_password)
        member.save(update_fields=["password"])
        revoke_all_refresh_sessions(member)
        return {"message": "Password reset successfully."}
