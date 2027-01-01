"""Authentication challenge fixtures."""

from __future__ import annotations

from datetime import timedelta

from django.contrib.auth.hashers import make_password
from django.utils import timezone

from apps.authn.models import EmailAuthChallenge


def _challenge(member, *, code="123456", purpose=EmailAuthChallenge.Purpose.LOGIN, **kwargs):
    values = {
        "member": member,
        "purpose": purpose,
        "target_email": "user@example.com",
        "code_hash": make_password(code),
        "expires_at": timezone.now() + timedelta(minutes=5),
        "max_attempts": 5,
        "last_sent_at": timezone.now(),
        "status": EmailAuthChallenge.Status.PENDING,
    }
    values.update(kwargs)
    return EmailAuthChallenge.objects.create(**values)
