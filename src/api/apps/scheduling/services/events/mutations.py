"""Create, update, duplicate, and delete events."""

import hashlib
import json
import uuid

from django.db import IntegrityError, transaction
from django.utils import timezone

from apps.scheduling.models import Event, EventDeletionRecord, UserEvent
from apps.scheduling.services.event_settings.configuration import parse_event_configuration
from apps.scheduling.services.events.types import EventManagementError
from apps.scheduling.services.results.state import ensure_result_snapshot

from .codes import generate_event_code


def _require_expected_version(data) -> int:
    expected_version = data.get("expectedVersion")
    if isinstance(expected_version, bool) or not isinstance(expected_version, int):
        raise EventManagementError("expectedVersion is required", status_code=428)
    return expected_version


def _require_idempotency_key(data) -> uuid.UUID:
    raw_key = data.get("idempotencyKey")
    try:
        return uuid.UUID(str(raw_key))
    except (TypeError, ValueError, AttributeError) as exc:
        raise EventManagementError("idempotencyKey must be a UUID") from exc


def _fingerprint(payload) -> str:
    serialized = json.dumps(payload, sort_keys=True, separators=(",", ":"))
    return hashlib.sha256(serialized.encode("utf-8")).hexdigest()


def _unique_event_code() -> str:
    for _attempt in range(3):
        code = generate_event_code()
        if Event.objects.filter(code=code).exists():
            continue
        if EventDeletionRecord.objects.filter(code=code).exists():
            continue
        return code
    raise EventManagementError("Failed to generate unique code", status_code=500)


def _insert_event(*, organizer, configuration, status, now) -> Event:
    for _attempt in range(3):
        code = _unique_event_code()
        try:
            with transaction.atomic():
                event = Event.objects.create(
                    code=code,
                    organizer=organizer,
                    status=status,
                    opened_at=now if status == Event.Status.ACTIVE else None,
                    **configuration,
                )
                ensure_result_snapshot(event)
                return event
        except IntegrityError:
            continue
    raise EventManagementError("Failed to generate unique code", status_code=500)


@transaction.atomic
def create_event(*, organizer, data) -> Event:
    configuration = parse_event_configuration(data)
    initial_status = data.get("status", Event.Status.ACTIVE)
    if initial_status != Event.Status.ACTIVE:
        raise EventManagementError("New events must start as active.")
    current_time = timezone.now()
    if (
        configuration["response_deadline"] is not None
        and current_time >= configuration["response_deadline"]
    ):
        raise EventManagementError("An active event must have a future response deadline")
    event = _insert_event(
        organizer=organizer,
        configuration=configuration,
        status=initial_status,
        now=current_time,
    )
    UserEvent.objects.create(member=organizer, event=event, role="organizer")
    return event
