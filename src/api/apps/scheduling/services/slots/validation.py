from __future__ import annotations

from apps.scheduling.services.slots.types import (
    MINUTES_PER_DAY,
    SUPPORTED_SLOT_MINUTES,
    SlotConfigurationError,
)


def parse_time_value(value, label: str) -> int:
    if not isinstance(value, str):
        raise SlotConfigurationError(f"{label} must use HH:MM format.")
    parts = value.split(":")
    if len(parts) != 2 or not all(part.isdigit() for part in parts):
        raise SlotConfigurationError(f"{label} must use HH:MM format.")
    hour, minute = (int(part) for part in parts)
    if hour < 0 or hour > 23 or minute < 0 or minute > 59:
        raise SlotConfigurationError(f"{label} must be a valid time.")
    return hour * 60 + minute


def format_time_value(minutes: int) -> str:
    normalized = minutes % MINUTES_PER_DAY
    return f"{normalized // 60:02d}:{normalized % 60:02d}"


def event_window_duration_minutes(event) -> int:
    duration = event.end_minutes - event.start_minutes
    if event.spans_next_day:
        duration += MINUTES_PER_DAY
    if duration <= 0 or duration > MINUTES_PER_DAY:
        raise SlotConfigurationError("The event window direction is invalid.")
    return duration


def validate_minute_configuration(event) -> None:
    if event.slot_minutes not in SUPPORTED_SLOT_MINUTES:
        raise SlotConfigurationError("slotMinutes must be 15 or 30.")
    if not 0 <= event.start_minutes < MINUTES_PER_DAY:
        raise SlotConfigurationError("startTime must be a valid time.")
    if not 0 <= event.end_minutes < MINUTES_PER_DAY:
        raise SlotConfigurationError("endTime must be a valid time.")
    if event.spans_next_day and event.end_minutes > event.start_minutes:
        raise SlotConfigurationError("An overnight event must end at or before its start time.")
    if not event.spans_next_day and event.end_minutes <= event.start_minutes:
        raise SlotConfigurationError("Event start and end times must be different.")
    event_window_duration_minutes(event)
    if event.start_minutes % event.slot_minutes or event.end_minutes % event.slot_minutes:
        raise SlotConfigurationError(
            f"Start and end times must align to {event.slot_minutes}-minute slots."
        )
