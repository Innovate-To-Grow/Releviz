from __future__ import annotations

from dataclasses import dataclass

from django.conf import settings
from django.utils import timezone

from apps.scheduling.models import TemporaryEventSession


@dataclass(frozen=True)
class TemporarySessionCredential:
    session: TemporaryEventSession
    cookie_value: str


def set_temporary_session_cookie(response, credential: TemporarySessionCredential) -> None:
    max_age = max(
        int((credential.session.expires_at - timezone.now()).total_seconds()),
        0,
    )
    response.set_cookie(
        settings.TEMP_EVENT_COOKIE_NAME,
        credential.cookie_value,
        max_age=max_age,
        httponly=True,
        secure=settings.TEMP_EVENT_COOKIE_SECURE,
        samesite=settings.TEMP_EVENT_COOKIE_SAMESITE,
        path=settings.TEMP_EVENT_COOKIE_PATH,
    )


def clear_temporary_session_cookie(response) -> None:
    response.delete_cookie(
        settings.TEMP_EVENT_COOKIE_NAME,
        path=settings.TEMP_EVENT_COOKIE_PATH,
        samesite=settings.TEMP_EVENT_COOKIE_SAMESITE,
    )
