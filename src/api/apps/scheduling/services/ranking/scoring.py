from __future__ import annotations

from collections import deque

from django.utils import timezone

from apps.scheduling.services.ranking.windows import _open_runs, _window_suggestion
from apps.scheduling.services.slots import blocked_slot_indices, build_event_slot_groups

# Scores are sorted at this many decimals, so windows that tie exactly
# (0.1 + 0.2 against 0.3 of the weight, say) fall through to the tie-breaks.
SORT_PRECISION = 9


def _sliding_window_minima(values: list[float], slots, window_size: int) -> list[float]:
    """Return one minimum per contiguous window in linear time."""

    minima: list[float] = []
    candidates: deque[tuple[int, float]] = deque()
    for position, slot in enumerate(slots):
        value = values[slot.index]
        while candidates and candidates[-1][1] >= value:
            candidates.pop()
        candidates.append((position, value))
        first_position = position - window_size + 1
        while candidates and candidates[0][0] < first_position:
            candidates.popleft()
        if first_position >= 0:
            minima.append(candidates[0][1])
    return minima


def _score_windows(event, channel_results, counted, window_size, now):
    current_time = now or timezone.now()
    blocked = blocked_slot_indices(event)
    open_runs = [
        (group, run)
        for group in build_event_slot_groups(event)
        for run in _open_runs(group, blocked)
    ]
    channel_positions = {
        channel: position for position, channel in enumerate(channel_results.keys())
    }
    counted_total = len(counted)
    total_weight = sum(entry["weight"] for entry in counted if entry["weight"] > 0)
    candidate_total = 0
    zero_weight_only = False
    viable = []

    for channel in channel_results:
        for group, run in open_runs:
            if len(run) < window_size:
                continue
            windows = [
                run[position : position + window_size]
                for position in range(len(run) - window_size + 1)
            ]
            suggestions = [
                _window_suggestion(event, group, slots, current_time) for slots in windows
            ]
            metrics = [
                {
                    "weightedTotal": 0.0,
                    "unweightedTotal": 0.0,
                    "fullyAvailable": 0,
                    "partiallyAvailable": 0,
                    "unavailable": 0,
                }
                for _window in windows
            ]

            for entry in counted:
                minima = _sliding_window_minima(
                    entry["availability"][channel],
                    run,
                    window_size,
                )
                weight = entry["weight"]
                for position, value in enumerate(minima):
                    metric = metrics[position]
                    metric["unweightedTotal"] += value
                    if weight > 0:
                        metric["weightedTotal"] += value * weight
                    if value >= 1:
                        metric["fullyAvailable"] += 1
                    elif value > 0:
                        metric["partiallyAvailable"] += 1
                    else:
                        metric["unavailable"] += 1

            for position, (slots, suggestion, metric) in enumerate(
                zip(windows, suggestions, metrics, strict=True)
            ):
                if suggestion is None:
                    continue
                candidate_total += 1
                raw_weighted_score = metric["weightedTotal"] / total_weight if total_weight else 0.0
                raw_unweighted_score = metric["unweightedTotal"] / counted_total
                # Viable only when someone with a weight above 0 has a value
                # above 0 in every slot: a sum of non-negative terms is 0 only
                # when every term is. Weight-0 availability alone never counts.
                if raw_weighted_score <= 0:
                    zero_weight_only = zero_weight_only or raw_unweighted_score > 0
                    continue
                viable.append(
                    (
                        (
                            -round(raw_weighted_score, SORT_PRECISION),
                            -round(raw_unweighted_score, SORT_PRECISION),
                            -metric["fullyAvailable"],
                            slots[0].index,
                            channel_positions[channel],
                            position,
                        ),
                        channel,
                        group,
                        slots,
                        suggestion,
                        raw_weighted_score,
                        raw_unweighted_score,
                        metric,
                    )
                )
    return viable, candidate_total, zero_weight_only, total_weight
