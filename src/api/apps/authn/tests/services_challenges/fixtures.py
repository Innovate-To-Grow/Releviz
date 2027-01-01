"""Tests for email.challenges verify/queries internals and the challenge model."""

from datetime import timedelta

from django.contrib.auth.hashers import make_password
from django.utils import timezone

from apps.authn.models import ContactEmail, Member
from apps.authn.models.security import EmailAuthChallenge

PURPOSE = EmailAuthChallenge.Purpose.LOGIN


def _make_member():
    member = Member.objects.create_user(password="StrongPass123!", is_active=True)
    ContactEmail.objects.create(
        member=member, email_address="user@example.com", email_type="primary", verified=True
    )
    return member


def _make_challenge(member, code="123456", **overrides):
    defaults = {
        "member": member,
        "purpose": PURPOSE,
        "target_email": "user@example.com",
        "code_hash": make_password(code),
        "expires_at": timezone.now() + timedelta(minutes=10),
        "max_attempts": 5,
        "last_sent_at": timezone.now(),
        "status": EmailAuthChallenge.Status.PENDING,
    }
    defaults.update(overrides)
    return EmailAuthChallenge.objects.create(**defaults)
