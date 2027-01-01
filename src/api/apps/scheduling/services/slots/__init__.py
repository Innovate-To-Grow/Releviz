"""Authoritative time slots and validation for weekly and dated events."""

from apps.scheduling.services.slots.counts import event_slot_count
from apps.scheduling.services.slots.groups import (
    api_slot_groups,
    blocked_slot_indices,
    build_event_slot_groups,
)
from apps.scheduling.services.slots.local_time import valid_localizations
from apps.scheduling.services.slots.types import (
    MAX_EVENT_SLOTS,
    MAX_SPECIFIC_DATES,
    MINUTES_PER_DAY,
    SUPPORTED_SLOT_MINUTES,
    WEEKDAY_LABELS,
    EventSlot,
    EventSlotGroup,
    SlotConfigurationError,
)
from apps.scheduling.services.slots.validation import (
    event_window_duration_minutes,
    format_time_value,
    parse_time_value,
    validate_minute_configuration,
)

__all__ = [
    "EventSlot",
    "EventSlotGroup",
    "MAX_EVENT_SLOTS",
    "MAX_SPECIFIC_DATES",
    "MINUTES_PER_DAY",
    "SUPPORTED_SLOT_MINUTES",
    "SlotConfigurationError",
    "WEEKDAY_LABELS",
    "api_slot_groups",
    "blocked_slot_indices",
    "build_event_slot_groups",
    "event_slot_count",
    "event_window_duration_minutes",
    "format_time_value",
    "parse_time_value",
    "valid_localizations",
    "validate_minute_configuration",
]
