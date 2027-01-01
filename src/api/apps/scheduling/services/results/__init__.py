"""Result aggregation, recommendations, and cached snapshots."""

from apps.scheduling.services.ranking.aggregation import (
    build_event_results,
    classify_event_responses,
    parse_availability,
    participant_availability,
    participant_has_valid_submission,
    result_channels,
)
from apps.scheduling.services.ranking.recommendations import (
    MAX_RECOMMENDATIONS,
    RECOMMENDATION_RULE_VERSION,
    build_ranked_recommendations,
)
from apps.scheduling.services.results.invalidation import (
    flush_event_result_invalidations,
    mark_event_results_dirty,
    request_event_results_recompute,
)
from apps.scheduling.services.results.recompute import recompute_event_results
from apps.scheduling.services.results.snapshots import (
    result_snapshot_state,
    serialize_result_snapshot,
)
from apps.scheduling.services.results.state import ensure_result_snapshot
from apps.scheduling.services.results.worker import recompute_due_event_results

__all__ = [
    "MAX_RECOMMENDATIONS",
    "RECOMMENDATION_RULE_VERSION",
    "build_event_results",
    "build_ranked_recommendations",
    "classify_event_responses",
    "ensure_result_snapshot",
    "flush_event_result_invalidations",
    "mark_event_results_dirty",
    "parse_availability",
    "participant_availability",
    "participant_has_valid_submission",
    "recompute_due_event_results",
    "recompute_event_results",
    "request_event_results_recompute",
    "result_channels",
    "result_snapshot_state",
    "serialize_result_snapshot",
]
