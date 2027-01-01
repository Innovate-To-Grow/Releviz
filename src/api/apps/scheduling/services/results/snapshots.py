"""Cache, invalidate, and recompute event result snapshots."""

from __future__ import annotations

from apps.scheduling.models import Event, EventResultSnapshot
from apps.scheduling.services.results.invalidation import flush_event_result_invalidations
from apps.scheduling.services.results.state import ensure_result_snapshot


def result_snapshot_state(snapshot: EventResultSnapshot) -> dict:
    """The freshness fields of a snapshot, without its payload."""

    return {
        "status": snapshot.status,
        "requestedRevision": snapshot.requested_revision,
        "computedRevision": snapshot.computed_revision,
        "generatedAt": (
            snapshot.completed_at.isoformat() if snapshot.completed_at is not None else None
        ),
    }


def serialize_result_snapshot(event: Event) -> dict:
    flush_event_result_invalidations(event)
    snapshot = ensure_result_snapshot(event)
    return {
        **result_snapshot_state(snapshot),
        "lastError": snapshot.last_error if snapshot.status == "failed" else "",
        "results": snapshot.payload or None,
    }
