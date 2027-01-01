from __future__ import annotations

from django.db import transaction
from django.db.models import F
from django.utils import timezone

from apps.scheduling.models import Event, EventResultInvalidation, EventResultSnapshot
from apps.scheduling.services.results.state import _snapshot_defaults


def mark_event_results_dirty(event_or_id) -> int:
    """Atomically advance an event revision and request one coalesced recomputation."""

    event_id = getattr(event_or_id, "pk", event_or_id)
    with transaction.atomic():
        event = Event.objects.select_for_update().get(pk=event_id)
        Event.objects.filter(pk=event.pk).update(results_revision=F("results_revision") + 1)
        event.refresh_from_db(fields=["results_revision"])
        snapshot, _created = EventResultSnapshot.objects.select_for_update().get_or_create(
            event=event,
            defaults=_snapshot_defaults(event),
        )
        snapshot.requested_revision = event.results_revision
        snapshot.status = "refreshing"
        snapshot.last_error = ""
        snapshot.save(
            update_fields=[
                "requested_revision",
                "status",
                "last_error",
                "updated_at",
            ]
        )
    if isinstance(event_or_id, Event):
        event_or_id.results_revision = event.results_revision
    return event.results_revision


def _flush_locked_event_invalidations(
    event: Event,
) -> tuple[int, EventResultSnapshot | None]:
    """Consume pending invalidations while the caller holds the Event row lock."""

    pending_ids = list(
        EventResultInvalidation.objects.select_for_update()
        .filter(event=event, processed_at__isnull=True)
        .order_by("created_at")
        .values_list("pk", flat=True)
    )
    if not pending_ids:
        return event.results_revision, None

    Event.objects.filter(pk=event.pk).update(
        results_revision=F("results_revision") + len(pending_ids)
    )
    event.results_revision += len(pending_ids)
    revision = event.results_revision
    snapshot, _created = EventResultSnapshot.objects.select_for_update().get_or_create(
        event=event,
        defaults=_snapshot_defaults(event),
    )
    snapshot.requested_revision = revision
    snapshot.status = EventResultSnapshot.Status.REFRESHING
    snapshot.last_error = ""
    snapshot.save(
        update_fields=[
            "requested_revision",
            "status",
            "last_error",
            "updated_at",
        ]
    )
    processed_at = timezone.now()
    EventResultInvalidation.objects.filter(pk__in=pending_ids).update(
        processed_at=processed_at,
        updated_at=processed_at,
    )
    return revision, snapshot


def flush_event_result_invalidations(event_or_id) -> int | None:
    """Coalesce durable response-write signals into one short revision transaction."""

    event_id = getattr(event_or_id, "pk", event_or_id)
    with transaction.atomic():
        event = Event.objects.select_for_update().filter(pk=event_id).first()
        if event is None:
            return None
        revision, _snapshot = _flush_locked_event_invalidations(event)
    if isinstance(event_or_id, Event):
        event_or_id.results_revision = revision
    return revision


def request_event_results_recompute(event_or_id) -> EventResultInvalidation:
    """Persist a result invalidation without locking the shared Event row."""

    event_id = getattr(event_or_id, "pk", event_or_id)
    return EventResultInvalidation.objects.create(event_id=event_id)
