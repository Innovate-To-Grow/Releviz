from __future__ import annotations

from datetime import UTC, datetime, time, timedelta
from zoneinfo import ZoneInfo

from django.utils import timezone

from apps.scheduling.services.slots import valid_localizations


def _as_utc(value: datetime) -> datetime:
    if timezone.is_naive(value):
        value = value.replace(tzinfo=UTC)
    return value.astimezone(UTC)


def _meeting_duration_minutes(event) -> int:
    """Return the configured duration, with a fallback for lightweight test doubles."""

    return int(getattr(event, "meeting_duration_minutes", event.slot_minutes))


def _weekly_suggestion(event, group, slots, current_time: datetime):
    zone = ZoneInfo(event.timezone)
    current_time = _as_utc(current_time)
    local_today = current_time.astimezone(zone).date()
    first_slot = slots[0]

    for day_offset in range(15):
        base_date = local_today + timedelta(days=day_offset)
        weekday = (base_date.weekday() + 1) % 7
        if weekday != group.weekday:
            continue

        boundaries = [
            datetime.combine(
                base_date + timedelta(days=first_slot.start_day_offset),
                time.fromisoformat(first_slot.local_start),
            ),
            *[
                datetime.combine(
                    base_date + timedelta(days=slot.end_day_offset),
                    time.fromisoformat(slot.local_end),
                )
                for slot in slots
            ],
        ]
        localized_boundaries = [valid_localizations(boundary, zone) for boundary in boundaries]
        if any(len(candidates) != 1 for candidates in localized_boundaries):
            continue
        starts_at = localized_boundaries[0][0].astimezone(UTC)
        ends_at = localized_boundaries[-1][0].astimezone(UTC)
        if starts_at >= current_time and ends_at > starts_at:
            return starts_at, ends_at
    return None


def _window_suggestion(event, group, slots, current_time: datetime):
    first_slot = slots[0]
    last_slot = slots[-1]
    if first_slot.starts_at is not None and last_slot.ends_at is not None:
        starts_at = first_slot.starts_at.astimezone(UTC)
        if starts_at < _as_utc(current_time):
            return None
        return starts_at, last_slot.ends_at.astimezone(UTC)
    return _weekly_suggestion(event, group, slots, current_time)


def _window_label(group, slots) -> str:
    first_slot = slots[0]
    last_slot = slots[-1]
    start_suffix = f" +{first_slot.start_day_offset}d" if first_slot.start_day_offset else ""
    end_suffix = f" +{last_slot.end_day_offset}d" if last_slot.end_day_offset else ""
    return f"{group.label} {first_slot.local_start}{start_suffix}–{last_slot.local_end}{end_suffix}"


def _open_runs(group, blocked: frozenset[int]) -> list[tuple]:
    """Split a group's slots into the contiguous runs left between blocked slots.

    A blocked slot breaks a run exactly like the group boundary does, so no
    candidate window can ever span one.
    """

    runs = []
    current = []
    for slot in group.slots:
        if slot.index in blocked:
            if current:
                runs.append(tuple(current))
            current = []
            continue
        current.append(slot)
    if current:
        runs.append(tuple(current))
    return runs
