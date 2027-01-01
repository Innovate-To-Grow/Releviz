from __future__ import annotations

from django.contrib.auth import get_user_model
from rest_framework import serializers

from apps.authn.services.account.auth_email import resolve_auth_email
from apps.authn.services.email.challenges import issue_email_challenge

from .base import PURPOSE, BaseCodeVerifySerializer, BaseEmailSerializer

Member = get_user_model()


def _event_registration_temporary_member(*, email: str, event_code: str):
    """Identify a temporary email and resolve it only for its bound event invite.

    Unified auth intentionally remains enumeration-resistant. An active,
    unverified account is eligible for registration only when the requested
    event has both the participant and invitation records created by the
    organizer for this exact member and email address. The first return value
    distinguishes a blocked temporary identity from an ordinary registration.
    """

    from apps.authn.models import ContactEmail
    from apps.scheduling.models import EventInvitation, Participant

    contact = (
        ContactEmail.objects.select_related("member")
        .filter(
            email_address__iexact=email,
            verified=False,
            member__access_level=Member.AccessLevel.TEMPORARY,
        )
        .first()
    )
    if contact is None or contact.member_id is None:
        return False, None
    if not event_code or not contact.member.is_active:
        return True, None

    participant = (
        Participant.objects.filter(
            event__code=event_code,
            member_id=contact.member_id,
        )
        .values("event_id")
        .first()
    )
    if participant is None:
        return True, None

    invitation_matches = EventInvitation.objects.filter(
        event_id=participant["event_id"],
        member_id=contact.member_id,
        email__iexact=email,
    ).exists()
    return True, contact.member if invitation_matches else None


class LoginCodeRequestSerializer(BaseEmailSerializer):
    def save(self):
        resolved = resolve_auth_email(self.validated_data["email"], require_active=True)
        if resolved is not None:
            issue_email_challenge(
                member=resolved.member,
                purpose=PURPOSE.LOGIN,
                target_email=resolved.delivery_email,
                link_flow="login",
                link_source="login",
            )
        return {"message": "If an eligible account exists, a verification code has been sent."}


class LoginCodeVerifySerializer(BaseCodeVerifySerializer):
    purpose = PURPOSE.LOGIN


class RegisterVerifyCodeSerializer(BaseCodeVerifySerializer):
    purpose = PURPOSE.REGISTER


class RegisterResendCodeSerializer(BaseEmailSerializer):
    def save(self):
        from apps.authn.models import ContactEmail

        contact = (
            ContactEmail.objects.filter(
                email_address__iexact=self.validated_data["email"],
                member__is_active=False,
                verified=False,
            )
            .select_related("member")
            .first()
        )
        member = contact.member if contact else None
        if member is None:
            raise serializers.ValidationError(
                {"email": "No pending registration was found for this email."}
            )
        issue_email_challenge(
            member=member,
            purpose=PURPOSE.REGISTER,
            target_email=self.validated_data["email"],
            link_flow="register",
            link_source="register",
        )
        return {"message": "Verification code sent."}
