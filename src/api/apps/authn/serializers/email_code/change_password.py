from __future__ import annotations

from django.contrib.auth.password_validation import validate_password
from rest_framework import serializers

from apps.authn.constants import RECOVERY_CHANNEL_UNAVAILABLE, VERIFICATION_INVALID
from apps.authn.serializers.auth.credentials import decrypt_password_pair
from apps.authn.services.account import NoRecoveryChannelError, select_recovery_channel
from apps.authn.services.account.auth_email import get_member_auth_emails, normalize_email
from apps.authn.services.email.challenges import (
    AuthChallengeInvalid,
    consume_verification_token,
    issue_email_challenge,
    verify_email_code_and_mint_token,
)

from .base import PURPOSE, PasswordVerificationSerializer


class ChangePasswordCodeRequestSerializer(serializers.Serializer):
    """Request a password-create/change verification code.

    The verification channel is chosen by ``select_recovery_channel`` (verified
    primary email -> any verified email). ``email`` is optional and only used to
    disambiguate when the member has several verified emails (legacy clients
    echo it); it must be one of the member's verified emails.
    """

    email = serializers.EmailField(required=False, allow_blank=True)

    def validate(self, attrs: dict) -> dict:
        member = self.context["request"].user
        requested = normalize_email(attrs["email"]) if attrs.get("email") else None
        if requested and requested not in set(get_member_auth_emails(member)):
            raise serializers.ValidationError(
                {"email": "This email is not eligible for password change verification."}
            )
        try:
            attrs["selected"] = select_recovery_channel(member, requested_email=requested)
        except NoRecoveryChannelError:
            raise serializers.ValidationError({"detail": RECOVERY_CHANNEL_UNAVAILABLE}) from None
        return attrs

    def save(self):
        member = self.context["request"].user
        selected = self.validated_data["selected"]
        issue_email_challenge(
            member=member,
            purpose=PURPOSE.PASSWORD_CHANGE,
            target_email=selected.target_email,
        )
        return {
            "message": "Verification code sent.",
            "destination": selected.masked_destination,
        }


class ChangePasswordCodeVerifySerializer(PasswordVerificationSerializer):
    """Verify a password-change code and mint a verification token.

    ``email`` disambiguates the email case for members with several verified emails.
    """

    email = serializers.EmailField(required=False, allow_blank=True)
    code = serializers.CharField(required=True, min_length=6, max_length=6)

    def validate(self, attrs: dict) -> dict:
        member = self.context["request"].user
        requested = normalize_email(attrs["email"]) if attrs.get("email") else None
        try:
            selected = select_recovery_channel(member, requested_email=requested)
        except NoRecoveryChannelError:
            raise serializers.ValidationError({"detail": RECOVERY_CHANNEL_UNAVAILABLE}) from None

        try:
            _, attrs["verification_token"] = verify_email_code_and_mint_token(
                purpose=PURPOSE.PASSWORD_CHANGE,
                target_email=selected.target_email,
                code=attrs["code"],
                member=member,
            )
        except AuthChallengeInvalid:
            raise serializers.ValidationError({"detail": VERIFICATION_INVALID}) from None

        return attrs


class ChangePasswordCodeConfirmSerializer(serializers.Serializer):
    verification_token = serializers.CharField(required=True)
    new_password = serializers.CharField(write_only=True, required=True)
    new_password_confirm = serializers.CharField(write_only=True, required=True)
    key_id = serializers.CharField(required=False, allow_blank=True)

    def validate(self, attrs: dict) -> dict:
        attrs["decrypted_new_password"] = decrypt_password_pair(
            attrs, user=self.context["request"].user
        )
        return attrs

    def save(self):
        member = self.context["request"].user
        new_password = self.validated_data["decrypted_new_password"]
        validate_password(new_password, user=member)
        consume_verification_token(
            purpose=PURPOSE.PASSWORD_CHANGE,
            verification_token=self.validated_data["verification_token"],
            member=member,
        )
        member.set_password(new_password)
        member.save(update_fields=["password"])
        return {"message": "Password changed successfully."}
