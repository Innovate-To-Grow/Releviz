from __future__ import annotations

from datetime import UTC, date, datetime, timedelta
from zoneinfo import ZoneInfo

from apps.scheduling.services.slots.local_time import _offset_text, _resolve_boundary
from apps.scheduling.services.slots.types import (
    MAX_EVENT_SLOTS,
    MINUTES_PER_DAY,
    WEEKDAY_LABELS,
    EventSlot,
    EventSlotGroup,
    SlotConfigurationError,
)
from apps.scheduling.services.slots.validation import (
    event_window_duration_minutes,
    format_time_value,
    validate_minute_configuration,
)


def _blocked_rows(event, group_key: str) -> set[int]:
    """Return the blocked row positions stored for one slot group.

    Lightweight doubles may lack the attribute entirely, so the read is
    defensive rather than a plain attribute lookup.
    """

    blocked = getattr(event, "blocked_slots", None) or {}
    return set(blocked.get(group_key, []))


def _weekly_groups(event) -> list[EventSlotGroup]:
    selected_days = sorted(set(event.days or []))
    if not selected_days or any(
        isinstance(day, bool) or not isinstance(day, int) or day < 0 or day > 6
        for day in selected_days
    ):
        raise SlotConfigurationError("A weekly event must contain valid days 0-6.")

    duration = event_window_duration_minutes(event)
    slots_per_group = duration // event.slot_minutes
    groups = []
    index = 0
    for weekday in selected_days:
        group_key = f"weekday:{weekday}"
        blocked_rows = _blocked_rows(event, group_key)
        slots = []
        for row in range(slots_per_group):
            start_total = event.start_minutes + row * event.slot_minutes
            end_total = start_total + event.slot_minutes
            slots.append(
                EventSlot(
                    index=index,
                    local_start=format_time_value(start_total),
                    local_end=format_time_value(end_total),
                    start_day_offset=start_total // MINUTES_PER_DAY,
                    end_day_offset=end_total // MINUTES_PER_DAY,
                    blocked=row in blocked_rows,
                )
            )
            index += 1
        groups.append(
            EventSlotGroup(
                key=group_key,
                label=WEEKDAY_LABELS[weekday],
                weekday=weekday,
                slots=tuple(slots),
            )
        )
    return groups


def _specific_date_groups(event) -> list[EventSlotGroup]:
    configured_dates = event.specific_dates
    if not isinstance(configured_dates, list) or not configured_dates:
        raise SlotConfigurationError("A specific-date event must contain at least one date.")

    zone = ZoneInfo(event.timezone)
    groups = []
    index = 0
    for raw_date in configured_dates:
        try:
            base_date = date.fromisoformat(raw_date)
        except (TypeError, ValueError) as exc:
            raise SlotConfigurationError("specificDates must contain valid ISO dates.") from exc
        end_date = base_date
        if event.spans_next_day:
            end_date += timedelta(days=1)

        start_naive = datetime.combine(base_date, datetime.min.time()) + timedelta(
            minutes=event.start_minutes
        )
        end_naive = datetime.combine(end_date, datetime.min.time()) + timedelta(
            minutes=event.end_minutes
        )
        starts_at = _resolve_boundary(start_naive, zone, is_start=True).astimezone(UTC)
        ends_at = _resolve_boundary(end_naive, zone, is_start=False).astimezone(UTC)
        if ends_at <= starts_at:
            raise SlotConfigurationError(
                f"The event window on {raw_date} does not contain any real elapsed time."
            )

        elapsed_seconds = int((ends_at - starts_at).total_seconds())
        slot_seconds = event.slot_minutes * 60
        if elapsed_seconds % slot_seconds:
            raise SlotConfigurationError(
                f"The event window on {raw_date} cannot be divided into "
                f"{event.slot_minutes}-minute slots."
            )

        group_key = f"date:{raw_date}"
        blocked_rows = _blocked_rows(event, group_key)
        slots = []
        current = starts_at
        while current < ends_at:
            following = current + timedelta(minutes=event.slot_minutes)
            start_local = current.astimezone(zone)
            end_local = following.astimezone(zone)
            slots.append(
                EventSlot(
                    index=index,
                    local_start=start_local.strftime("%H:%M"),
                    local_end=end_local.strftime("%H:%M"),
                    start_day_offset=(start_local.date() - base_date).days,
                    end_day_offset=(end_local.date() - base_date).days,
                    starts_at=current,
                    ends_at=following,
                    start_offset=_offset_text(start_local),
                    end_offset=_offset_text(end_local),
                    fold=start_local.fold,
                    blocked=len(slots) in blocked_rows,
                )
            )
            index += 1
            current = following

        groups.append(
            EventSlotGroup(
                key=group_key,
                label=raw_date,
                date_value=raw_date,
                slots=tuple(slots),
            )
        )
    return groups


def build_event_slot_groups(event) -> tuple[EventSlotGroup, ...]:
    validate_minute_configuration(event)
    if event.day_selection_type == "specific_dates":
        groups = tuple(_specific_date_groups(event))
    elif event.day_selection_type == "days_of_week":
        groups = tuple(_weekly_groups(event))
    else:
        raise SlotConfigurationError("Invalid daySelectionType.")
    slot_count = sum(len(group.slots) for group in groups)
    if slot_count > MAX_EVENT_SLOTS:
        raise SlotConfigurationError(
            f"An event may contain at most {MAX_EVENT_SLOTS} availability slots."
        )
    return groups


def blocked_slot_indices(event) -> frozenset[int]:
    """Return the absolute index of every organizer-blocked slot."""

    return frozenset(
        slot.index
        for group in build_event_slot_groups(event)
        for slot in group.slots
        if slot.blocked
    )


def api_slot_groups(event) -> list[dict]:
    return [group.as_api() for group in build_event_slot_groups(event)]
