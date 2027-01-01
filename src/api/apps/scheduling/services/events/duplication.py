from django.db import transaction
from django.utils import timezone

from apps.scheduling.models import Event, EventDuplicationRequest, UserEvent
from apps.scheduling.services.event_settings.fields import CONFIGURATION_FIELDS
from apps.scheduling.services.events.mutations import (
    _fingerprint,
    _insert_event,
    _require_expected_version,
    _require_idempotency_key,
)
from apps.scheduling.services.events.types import EventManagementError

from .types import EventDuplicateResult


def _copy_name(source_name: str) -> str:
    suffix = " (copy)"
    return f"{source_name[: 200 - len(suffix)]}{suffix}"


@transaction.atomic
def duplicate_event(*, organizer, code, data) -> EventDuplicateResult:
    source = Event.objects.select_for_update().filter(code=code).first()
    if source is None:
        raise EventManagementError("Event not found", status_code=404)
    if source.organizer_id != organizer.pk:
        raise EventManagementError(
            "Only the organizer can duplicate this event",
            status_code=403,
        )

    expected_version = _require_expected_version(data)
    idempotency_key = _require_idempotency_key(data)
    requested_name = data.get("name")
    if requested_name is not None:
        requested_name = str(requested_name).strip()
        if not requested_name:
            raise EventManagementError("Duplicate event name cannot be empty")
        if len(requested_name) > 200:
            raise EventManagementError("Event name too long (max 200)")
    request_fingerprint = _fingerprint(
        {
            "expectedVersion": expected_version,
            "name": requested_name,
        }
    )

    existing_request = (
        EventDuplicationRequest.objects.select_related("duplicate_event")
        .filter(source_event=source, idempotency_key=idempotency_key)
        .first()
    )
    if existing_request is not None:
        if existing_request.request_fingerprint != request_fingerprint:
            raise EventManagementError(
                "This duplication key was already used with different details.",
                status_code=409,
            )
        if existing_request.duplicate_event is None:
            raise EventManagementError(
                "The event created by this duplication request has been deleted.",
                status_code=410,
            )
        return EventDuplicateResult(
            event=existing_request.duplicate_event,
            idempotent=True,
        )

    if source.version != expected_version:
        raise EventManagementError(
            "The event changed in another session. Reload it before duplicating.",
            status_code=409,
            event=source,
        )

    configuration = {field: getattr(source, field) for field in CONFIGURATION_FIELDS}
    configuration["name"] = requested_name or _copy_name(source.name)
    current_time = timezone.now()
    if (
        configuration["response_deadline"] is not None
        and configuration["response_deadline"] <= current_time
    ):
        configuration["response_deadline"] = None
    duplicate = _insert_event(
        organizer=organizer,
        configuration=configuration,
        status=Event.Status.ACTIVE,
        now=current_time,
    )
    UserEvent.objects.create(member=organizer, event=duplicate, role="organizer")
    EventDuplicationRequest.objects.create(
        source_event=source,
        duplicate_event=duplicate,
        requested_by=organizer,
        idempotency_key=idempotency_key,
        request_fingerprint=request_fingerprint,
        source_version=source.version,
    )
    return EventDuplicateResult(event=duplicate, idempotent=False)
