from __future__ import annotations

import hashlib
import hmac
import uuid

from django.conf import settings
from django.utils import timezone

from apps.scheduling.models import TemporaryEventSession


def temporary_session_from_request(
    request,
    *,
    event_code: str = "",
    update_last_seen: bool = True,
) -> TemporaryEventSession | None:
    cookie_value = str(request.COOKIES.get(settings.TEMP_EVENT_COOKIE_NAME, "") or "")
    session_id, separator, raw_secret = cookie_value.partition(".")
    if not separator or not raw_secret:
        return None
    try:
        parsed_session_id = uuid.UUID(session_id)
    except (TypeError, ValueError, AttributeError):
        return None

    session = (
        TemporaryEventSession.objects.select_related(
            "member",
            "participant",
            "participant__event",
            "invitation",
        )
        .filter(pk=parsed_session_id)
        .first()
    )
    if session is None:
        return None
    supplied_hash = hashlib.sha256(raw_secret.encode()).hexdigest()
    relationship_valid = (
        session.member_id == session.participant.member_id
        and session.invitation.member_id == session.member_id
        and session.invitation.event_id == session.participant.event_id
    )
    event_matches = not event_code or session.participant.event.code == event_code
    account_is_temporary = (
        getattr(session.member, "access_level", "full") == "temporary" and session.member.is_active
    )
    if (
        not session.active
        or not hmac.compare_digest(session.secret_hash, supplied_hash)
        or not relationship_valid
        or not event_matches
        or not account_is_temporary
    ):
        if session.revoked_at is None and not account_is_temporary:
            session.revoke()
        return None

    if update_last_seen:
        session.last_seen_at = timezone.now()
        session.save(update_fields=["last_seen_at", "updated_at"])
    return session


def temporary_session_member_has_full_access(request, *, event_code: str = "") -> bool:
    """Recognize a valid old temp cookie after its member has been upgraded."""

    cookie_value = str(request.COOKIES.get(settings.TEMP_EVENT_COOKIE_NAME, "") or "")
    session_id, separator, raw_secret = cookie_value.partition(".")
    if not separator or not raw_secret:
        return False
    try:
        parsed_session_id = uuid.UUID(session_id)
    except (TypeError, ValueError, AttributeError):
        return False
    session = (
        TemporaryEventSession.objects.select_related(
            "member",
            "participant__event",
            "invitation",
        )
        .filter(pk=parsed_session_id)
        .first()
    )
    if session is None:
        return False
    relationship_valid = (
        session.member_id == session.participant.member_id
        and session.invitation.member_id == session.member_id
        and session.invitation.event_id == session.participant.event_id
    )
    event_matches = not event_code or session.participant.event.code == event_code
    supplied_hash = hashlib.sha256(raw_secret.encode()).hexdigest()
    return bool(
        relationship_valid
        and event_matches
        and hmac.compare_digest(session.secret_hash, supplied_hash)
        and getattr(session.member, "access_level", "full") == "full"
    )
