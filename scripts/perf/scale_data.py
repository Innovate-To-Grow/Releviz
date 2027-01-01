"""Deterministic data and metrics for the 1,000-person acceptance scenario."""

from __future__ import annotations

import math
from dataclasses import dataclass, field
from datetime import date, timedelta

PARTICIPANT_TOTAL = 1_000
DATE_TOTAL = 25
SLOTS_PER_DATE = 40
SLOT_TOTAL = DATE_TOTAL * SLOTS_PER_DATE
CHANNELS = ("inperson", "virtual")


@dataclass
class BenchmarkEvent:
    code: str = "PERF1000"
    mode: str = "mixed"
    timezone: str = "UTC"
    day_selection_type: str = "specific_dates"
    slot_minutes: int = 15
    meeting_duration_minutes: int = 60
    start_minutes: int = 9 * 60
    end_minutes: int = 19 * 60
    spans_next_day: bool = False
    days: list[int] = field(default_factory=list)
    specific_dates: list[str] = field(default_factory=list)


def percentile(values: list[float], percentile_value: float) -> float:
    """Return a nearest-rank percentile suitable for an acceptance gate."""

    ordered = sorted(values)
    rank = max(1, math.ceil((percentile_value / 100) * len(ordered)))
    return ordered[rank - 1]


def participant_weight(index: int) -> float:
    # Zero-weight participants contribute to the unweighted score only.
    return 0.0 if index % 20 == 0 else ((index % 10) + 1) / 10


def event_dates(first_date: date) -> list[str]:
    return [(first_date + timedelta(days=offset)).isoformat() for offset in range(DATE_TOTAL)]


def benchmark_event() -> BenchmarkEvent:
    first_date = date.today() + timedelta(days=1)
    return BenchmarkEvent(specific_dates=event_dates(first_date))


def participant_availability(participant_index: int, channel_index: int) -> list[float]:
    """Produce deterministic, varied 0/.25/.5/.75/1 scores."""

    return [
        ((participant_index * 17 + slot_index * 13 + channel_index * 7) % 5) / 4
        for slot_index in range(SLOT_TOTAL)
    ]


def fixture() -> tuple[BenchmarkEvent, dict]:
    from apps.scheduling.services.slots import build_event_slot_groups

    event = benchmark_event()
    groups = build_event_slot_groups(event)
    actual_slot_total = sum(len(group.slots) for group in groups)
    if actual_slot_total != SLOT_TOTAL:
        raise RuntimeError(f"expected {SLOT_TOTAL} slots, built {actual_slot_total}")

    counted = []
    for participant_index in range(PARTICIPANT_TOTAL):
        weight = participant_weight(participant_index)
        counted.append(
            {
                "availability": {
                    channel: participant_availability(participant_index, channel_index)
                    for channel_index, channel in enumerate(CHANNELS)
                },
                "weight": weight,
            }
        )
    return event, {"counted": counted, "unanswered": [], "excluded": []}
