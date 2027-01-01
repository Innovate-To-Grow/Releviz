from __future__ import annotations

from datetime import UTC, datetime
from zoneinfo import ZoneInfo

from apps.scheduling.services.slots.types import SlotConfigurationError


def _offset_text(value: datetime) -> str:
    raw = value.strftime("%z")
    return f"{raw[:3]}:{raw[3:]}"


def _valid_localizations(value: datetime, zone: ZoneInfo) -> list[datetime]:
    candidates = {}
    for fold in (0, 1):
        candidate = value.replace(tzinfo=zone, fold=fold)
        round_trip = candidate.astimezone(UTC).astimezone(zone).replace(tzinfo=None)
        if round_trip == value:
            candidates[candidate.astimezone(UTC)] = candidate
    return [candidates[key] for key in sorted(candidates)]


def valid_localizations(value: datetime, zone: ZoneInfo) -> tuple[datetime, ...]:
    return tuple(_valid_localizations(value, zone))


def _resolve_boundary(value: datetime, zone: ZoneInfo, *, is_start: bool) -> datetime:
    candidates = _valid_localizations(value, zone)
    if not candidates:
        raise SlotConfigurationError(
            f"{value.isoformat(timespec='minutes')} is a nonexistent local time in {zone.key}."
        )
    return candidates[0] if is_start else candidates[-1]
