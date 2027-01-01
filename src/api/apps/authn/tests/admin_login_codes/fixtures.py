"""
Tests for admin login via email verification code and password.
"""

from datetime import timedelta

from django.contrib.auth.hashers import make_password
from django.http import HttpResponse
from django.utils import timezone

from apps.authn.endpoints.admin.login_helpers import (
    LAST_ADMIN_LOGIN_COOKIE_NAME,
    set_last_admin_login_cookie,
)
from apps.authn.models.security import EmailAuthChallenge

LOGIN_URL = "/admin/login/"


PURPOSE = EmailAuthChallenge.Purpose.ADMIN_LOGIN


def _create_pending_challenge(member, email, code="123456"):
    return EmailAuthChallenge.objects.create(
        member=member,
        purpose=PURPOSE,
        target_email=email,
        code_hash=make_password(code),
        expires_at=timezone.now() + timedelta(minutes=10),
        max_attempts=5,
        last_sent_at=timezone.now(),
    )


def _create_expired_challenge(member, email, code="123456"):
    return EmailAuthChallenge.objects.create(
        member=member,
        purpose=PURPOSE,
        target_email=email,
        code_hash=make_password(code),
        expires_at=timezone.now() - timedelta(minutes=1),
        max_attempts=5,
        status=EmailAuthChallenge.Status.EXPIRED,
        last_sent_at=timezone.now() - timedelta(minutes=11),
    )


def _last_admin_cookie_value(member):
    response = HttpResponse()
    set_last_admin_login_cookie(response, member)
    return response.cookies[LAST_ADMIN_LOGIN_COOKIE_NAME].value
