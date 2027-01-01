"""Slot geometry for an event: time windows, groups, and counts."""

from __future__ import annotations

from dataclasses import dataclass
from datetime import UTC, datetime

MINUTES_PER_DAY = 24 * 60

SUPPORTED_SLOT_MINUTES = (15, 30)

MAX_SPECIFIC_DATES = 31

MAX_EVENT_SLOTS = 1000

WEEKDAY_LABELS = ("Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat")


class SlotConfigurationError(ValueError):
    pass


@dataclass(frozen=True)
class EventSlot:
    index: int
    local_start: str
    local_end: str
    start_day_offset: int
    end_day_offset: int
    starts_at: datetime | None = None
    ends_at: datetime | None = None
    start_offset: str | None = None
    end_offset: str | None = None
    fold: int | None = None
    blocked: bool = False

    def as_api(self) -> dict:
        data = {
            "index": self.index,
            "localStart": self.local_start,
            "localEnd": self.local_end,
            "startDayOffset": self.start_day_offset,
            "endDayOffset": self.end_day_offset,
            "blocked": self.blocked,
        }
        if self.starts_at is not None:
            data.update(
                {
                    "startsAt": self.starts_at.astimezone(UTC).isoformat(),
                    "endsAt": self.ends_at.astimezone(UTC).isoformat(),
                    "startOffset": self.start_offset,
                    "endOffset": self.end_offset,
                    "fold": self.fold,
                }
            )
        return data


@dataclass(frozen=True)
class EventSlotGroup:
    key: str
    label: str
    slots: tuple[EventSlot, ...]
    weekday: int | None = None
    date_value: str | None = None

    def as_api(self) -> dict:
        data = {
            "key": self.key,
            "label": self.label,
            "slots": [slot.as_api() for slot in self.slots],
        }
        if self.weekday is not None:
            data["weekday"] = self.weekday
        if self.date_value is not None:
            data["date"] = self.date_value
        return data
