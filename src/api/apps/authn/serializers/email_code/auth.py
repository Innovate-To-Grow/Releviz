"""Login, registration, and unified email auth serializers."""

from __future__ import annotations

from urllib.parse import urlsplit

from django.db import IntegrityError
from rest_framework import serializers

from apps.authn.constants import VERIFICATION_INVALID
from apps.authn.serializers.email_code.registration import (
    Member,
    _event_registration_temporary_member,
)
from apps.authn.services.account.auth_email import (
    claim_unclaimed_contact_email,
    get_pending_registration_member,
    registration_email_conflicts,
    resolve_auth_email,
)
from apps.authn.services.email.challenges import (
    AuthChallengeInvalid,
    issue_email_challenge,
    verify_email_code_for_purposes,
)

from .base import PURPOSE, BaseEmailSerializer, EmailCodeSerializer

EMAIL_AUTH_SOURCE_CHOICES = (
    ("login", "login"),
    ("subscribe", "subscribe"),
    ("event_registration", "event_registration"),
)


class UnifiedEmailAuthRequestSerializer(BaseEmailSerializer):
    source = serializers.ChoiceField(
        choices=EMAIL_AUTH_SOURCE_CHOICES, required=False, default="login"
    )
    # Event slug carried into the emailed auth link so the user lands back on the event they
    # were registering for. Format-validated only; a stale slug degrades to the event list.
    event = serializers.SlugField(required=False, allow_blank=True, default="")
    next = serializers.CharField(required=False, allow_blank=True, default="", max_length=2048)

    def validate_next(self, value: str) -> str:
        normalized = value.strip()
        parsed = urlsplit(normalized)
        if normalized and (
            not normalized.startswith("/")
            or normalized.startswith("//")
            or parsed.scheme
            or parsed.netloc
        ):
            raise serializers.ValidationError("Next must be a local Releviz path.")
        return normalized

    def _create_pending_member(self, email: str) -> Member:
        from apps.authn.models import ContactEmail

        member = Member(
            is_active=False,
            first_name="",
            last_name="",
        )
        member.set_unusable_password()
        member.save()
        if claim_unclaimed_contact_email(email, member=member) is None:
            pending_member = get_pending_registration_member(email)
            if pending_member is not None:
                # The race-lost row is intentionally retained when delete semantics
                # are configured to preserve member history.
                member.delete()
                return pending_member
            try:
                ContactEmail.objects.create(
                    member=member,
                    email_address=email,
                    email_type="primary",
                    verified=False,
                    subscribe=True,
                )
            except IntegrityError as exc:
                pending_member = get_pending_registration_member(email)
                # The race-lost row is intentionally retained when delete semantics
                # are configured to preserve member history.
                member.delete()
                if pending_member is not None:
                    return pending_member
                raise serializers.ValidationError(
                    {"email": "This email cannot be used for registration."}
                ) from exc
        return member

    def save(self):
        email = self.validated_data["email"]
        source = self.validated_data["source"]
        event = self.validated_data.get("event", "")
        next_path = self.validated_data.get("next", "")
        generic_response = {"message": "Check your email for a verification code."}
        resolved = resolve_auth_email(email, require_active=True)
        if resolved is not None:
            issue_email_challenge(
                member=resolved.member,
                purpose=PURPOSE.LOGIN,
                target_email=resolved.delivery_email,
                link_flow="auth",
                link_source=source,
                link_event=event,
                link_next=next_path,
            )
            return generic_response

        temporary_identity = False
        temporary_member = None
        if source == "event_registration":
            temporary_identity, temporary_member = _event_registration_temporary_member(
                email=email,
                event_code=event,
            )
        if temporary_member is not None:
            issue_email_challenge(
                member=temporary_member,
                purpose=PURPOSE.REGISTER,
                target_email=email,
                link_flow="auth",
                link_source=source,
                link_event=event,
                link_next=next_path,
            )
            return generic_response
        if temporary_identity:
            # Never let an unrelated or disabled temporary identity fall
            # through to the ordinary pending-registration path.
            return generic_response

        pending_member = get_pending_registration_member(email)
        if registration_email_conflicts(
            email,
            exclude_member_id=pending_member.pk if pending_member else None,
            allow_unclaimed=True,
        ):
            # Keep unified auth enumeration-resistant. This includes disabled
            # accounts with an already-verified address: they must never be
            # mistaken for a pending registration and silently reactivated.
            return generic_response

        member = pending_member or self._create_pending_member(email)
        # A brand-new address arriving from the sign-in form is a registration, not a
        # login: the emailed CTA label and description are keyed by link_source, so the
        # "login" source must not leak "Sign In to Your Account" into the "Verify your
        # email" message. Subscribe and event registration keep their own CTAs.
        if source == "login":
            link_flow, link_source = "register", "register"
        else:
            link_flow, link_source = "auth", source
        issue_email_challenge(
            member=member,
            purpose=PURPOSE.REGISTER,
            target_email=email,
            link_flow=link_flow,
            link_source=link_source,
            link_event=event,
            link_next=next_path,
        )
        return generic_response


class UnifiedEmailAuthVerifySerializer(EmailCodeSerializer):
    def validate(self, attrs: dict) -> dict:
        attrs = super().validate(attrs)
        approved_callback = self.context.get("approved_callback")
        try:
            result = verify_email_code_for_purposes(
                purposes=[PURPOSE.LOGIN, PURPOSE.REGISTER],
                target_email=attrs["email"],
                code=attrs["code"],
                approved_callback=approved_callback,
            )
        except AuthChallengeInvalid as exc:
            raise serializers.ValidationError({"detail": VERIFICATION_INVALID}) from exc

        if approved_callback is not None:
            attrs["approved_result"] = result
        else:
            attrs["challenge"] = result
            attrs["flow"] = "register" if result.purpose == PURPOSE.REGISTER else "login"
        return attrs
