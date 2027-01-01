from __future__ import annotations

from django.db import transaction
from django.utils import timezone

from apps.scheduling.models import Event, EventResultSnapshot
from apps.scheduling.services.ranking.aggregation import build_event_results
from apps.scheduling.services.results.claims import _claim_result_snapshot
from apps.scheduling.services.results.invalidation import (
    _flush_locked_event_invalidations,
    flush_event_result_invalidations,
)


def recompute_event_results(event_id, *, now=None, force: bool = False) -> dict:
    """Compute and publish one revision, discarding output if a newer revision wins."""

    flush_event_result_invalidations(event_id)
    current_time = now or timezone.now()
    event, snapshot, token = _claim_result_snapshot(
        event_id,
        now=current_time,
        force=force,
    )
    if event is None:
        return {"attempted": False, "status": "missing", "published": False}
    if token is None:
        return {
            "attempted": False,
            "status": snapshot.status,
            "published": False,
        }
    target_revision = snapshot.requested_revision

    try:
        payload = build_event_results(event, now=current_time)
    except Exception as exc:  # noqa: BLE001
        with transaction.atomic():
            latest_event = Event.objects.select_for_update().filter(pk=event.pk).first()
            if latest_event is None:
                return {"attempted": True, "status": "missing", "published": False}
            _latest_revision, invalidated_snapshot = _flush_locked_event_invalidations(latest_event)
            claimed = invalidated_snapshot or (
                EventResultSnapshot.objects.select_for_update().filter(pk=snapshot.pk).first()
            )
            if claimed is None:
                return {"attempted": True, "status": "missing", "published": False}
            if claimed.lock_token != token:
                return {
                    "attempted": True,
                    "status": claimed.status,
                    "published": False,
                }
            latest_revision = latest_event.results_revision
            claimed.requested_revision = latest_revision
            claimed.status = "failed" if latest_revision == target_revision else "refreshing"
            claimed.last_error = str(exc)[:4000]
            claimed.locked_at = None
            claimed.lock_token = None
            claimed.save(
                update_fields=[
                    "requested_revision",
                    "status",
                    "last_error",
                    "locked_at",
                    "lock_token",
                    "updated_at",
                ]
            )
        return {
            "attempted": True,
            "status": claimed.status,
            "published": False,
            "error": claimed.last_error,
        }

    completed_at = timezone.now() if now is None else current_time
    with transaction.atomic():
        latest_event = Event.objects.select_for_update().filter(pk=event.pk).first()
        if latest_event is None:
            return {"attempted": True, "status": "missing", "published": False}
        _latest_revision, invalidated_snapshot = _flush_locked_event_invalidations(latest_event)
        claimed = invalidated_snapshot or (
            EventResultSnapshot.objects.select_for_update().filter(pk=snapshot.pk).first()
        )
        if claimed is None:
            return {"attempted": True, "status": "missing", "published": False}
        if claimed.lock_token != token:
            return {
                "attempted": True,
                "status": claimed.status,
                "published": False,
            }
        if latest_event.results_revision != target_revision:
            claimed.requested_revision = latest_event.results_revision
            claimed.status = "refreshing"
            claimed.locked_at = None
            claimed.lock_token = None
            claimed.save(
                update_fields=[
                    "requested_revision",
                    "status",
                    "locked_at",
                    "lock_token",
                    "updated_at",
                ]
            )
            return {"attempted": True, "status": "refreshing", "published": False}

        claimed.payload = payload
        claimed.requested_revision = target_revision
        claimed.computed_revision = target_revision
        claimed.status = "fresh"
        claimed.completed_at = completed_at
        claimed.last_error = ""
        claimed.locked_at = None
        claimed.lock_token = None
        claimed.save(
            update_fields=[
                "payload",
                "requested_revision",
                "computed_revision",
                "status",
                "completed_at",
                "last_error",
                "locked_at",
                "lock_token",
                "updated_at",
            ]
        )
    return {"attempted": True, "status": "fresh", "published": True}
