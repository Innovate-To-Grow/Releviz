"""Validation and normalization of the event configuration payload."""

from django.core.exceptions import ValidationError

from apps.scheduling.models import Event
from apps.scheduling.services.event_settings.blocked import _has_open_window, _parse_blocked_slots
from apps.scheduling.services.event_settings.calendar import _daily_window, _day_selection
from apps.scheduling.services.event_settings.fields import _value
from apps.scheduling.services.event_settings.reminders import _reminder_settings
from apps.scheduling.services.events.types import EventManagementError
from apps.scheduling.services.slots import SlotConfigurationError, build_event_slot_groups
from apps.scheduling.validators import validate_iana_timezone


def parse_event_configuration(data, *, existing=None) -> dict:
    name = str(_value(data, "name", existing, "name", "") or "").strip()
    if not name:
        raise EventManagementError("Name is required")
    if len(name) > 200:
        raise EventManagementError("Event name too long (max 200)")

    start_minutes, end_minutes, spans_next_day, slot_minutes = _daily_window(data, existing)
    mode = str(_value(data, "mode", existing, "mode", "inperson") or "inperson")
    if mode not in {"virtual", "inperson", "mixed"}:
        raise EventManagementError("Invalid mode. Must be 'inperson', 'virtual', or 'mixed'")
    raw_location = _value(data, "location", existing, "location", "")
    location = "" if mode == "virtual" else (str(raw_location or "").strip() or "TBD")
    if len(location) > 500:
        raise EventManagementError("Location too long (max 500)")

    day_selection_type, selected_days, specific_dates = _day_selection(data, existing)
    view_permission = str(
        _value(
            data,
            "participantViewPermission",
            existing,
            "participant_view_permission",
            "own_only",
        )
        or "own_only"
    )
    if view_permission == "all":
        view_permission = "all_after_submit"
    if view_permission not in {"own_only", "all_after_submit", "realtime"}:
        raise EventManagementError("Invalid participantViewPermission value")

    event_timezone = str(_value(data, "timezone", existing, "timezone", "UTC") or "").strip()
    try:
        validate_iana_timezone(event_timezone)
    except ValidationError as exc:
        raise EventManagementError("timezone must be a valid IANA timezone") from exc

    response_deadline, reminders_enabled, reminder_hours_before = _reminder_settings(data, existing)
    access_mode = str(
        _value(data, "accessMode", existing, "access_mode", "invite_only") or "invite_only"
    )
    if access_mode not in {"invite_only", "open_link"}:
        raise EventManagementError("accessMode must be 'invite_only' or 'open_link'")

    starting_availability = str(
        _value(data, "startingAvailability", existing, "starting_availability", "available")
        or "available"
    )
    if starting_availability not in {"available", "busy"}:
        raise EventManagementError("startingAvailability must be 'available' or 'busy'")

    meeting_duration_minutes = _value(
        data,
        "meetingDurationMinutes",
        existing,
        "meeting_duration_minutes",
        30,
    )
    if isinstance(meeting_duration_minutes, bool):
        raise EventManagementError("meetingDurationMinutes must be an integer")
    try:
        meeting_duration_minutes = int(meeting_duration_minutes)
    except (TypeError, ValueError) as exc:
        raise EventManagementError("meetingDurationMinutes must be an integer") from exc
    if meeting_duration_minutes < 15 or meeting_duration_minutes > 480:
        raise EventManagementError("meetingDurationMinutes must be between 15 and 480")
    if meeting_duration_minutes % slot_minutes:
        raise EventManagementError("meetingDurationMinutes must be a multiple of slotMinutes")

    candidate = Event(
        start_minutes=start_minutes,
        end_minutes=end_minutes,
        slot_minutes=slot_minutes,
        spans_next_day=spans_next_day,
        days=selected_days,
        day_selection_type=day_selection_type,
        specific_dates=specific_dates,
        timezone=event_timezone,
    )
    try:
        slot_groups = build_event_slot_groups(candidate)
    except SlotConfigurationError as exc:
        raise EventManagementError(str(exc)) from exc
    required_slots = meeting_duration_minutes // slot_minutes
    if not any(len(group.slots) >= required_slots for group in slot_groups):
        raise EventManagementError("meetingDurationMinutes does not fit within any configured day")
    blocked_slots = _parse_blocked_slots(data, existing, slot_groups)
    if not _has_open_window(slot_groups, blocked_slots, required_slots):
        raise EventManagementError(
            f"Blocked slots leave no open window for a {meeting_duration_minutes}-minute meeting."
        )

    return {
        "name": name,
        "start_minutes": start_minutes,
        "end_minutes": end_minutes,
        "slot_minutes": slot_minutes,
        "spans_next_day": spans_next_day,
        "days": selected_days,
        "mode": mode,
        "location": location,
        "participant_view_permission": view_permission,
        "day_selection_type": day_selection_type,
        "specific_dates": specific_dates,
        "response_deadline": response_deadline,
        "timezone": event_timezone,
        "reminders_enabled": reminders_enabled,
        "reminder_hours_before": reminder_hours_before,
        "access_mode": access_mode,
        "starting_availability": starting_availability,
        "meeting_duration_minutes": meeting_duration_minutes,
        "blocked_slots": blocked_slots,
    }
