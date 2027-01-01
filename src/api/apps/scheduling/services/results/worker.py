from __future__ import annotations

from django.db.models import Case, F, IntegerField, Q, Value, When
from django.utils import timezone

from apps.scheduling.models import Event, EventResultInvalidation, EventResultSnapshot
from apps.scheduling.services.results.claims import RESULT_FAILURE_RETRY_DELAY, RESULT_LOCK_TIMEOUT
from apps.scheduling.services.results.invalidation import flush_event_result_invalidations
from apps.scheduling.services.results.recompute import recompute_event_results


def recompute_due_event_results(
    *,
    limit: int = 100,
    now=None,
    retry_failed: bool = True,
) -> dict:
    current_time = now or timezone.now()
    stale_before = current_time - RESULT_LOCK_TIMEOUT
    pending_event_ids = list(
        EventResultInvalidation.objects.filter(processed_at__isnull=True)
        .order_by()
        .values_list("event_id", flat=True)
        .distinct()[:limit]
    )
    for pending_event_id in pending_event_ids:
        flush_event_result_invalidations(pending_event_id)
    due = Event.objects.filter(
        Q(result_snapshot__isnull=True)
        | Q(result_snapshot__computed_revision__lt=F("results_revision"))
        # A failure at the computed revision (a recompute for a newer ranking
        # rule) is retried too, after the same delay as any other failure.
        | Q(result_snapshot__status=EventResultSnapshot.Status.FAILED)
        | (
            Q(result_snapshot__status=EventResultSnapshot.Status.REFRESHING)
            & (
                Q(result_snapshot__locked_at__isnull=True)
                | Q(result_snapshot__locked_at__lte=stale_before)
            )
        )
    )
    if not retry_failed:
        due = due.exclude(result_snapshot__status="failed")
    else:
        retry_before = current_time - RESULT_FAILURE_RETRY_DELAY
        due = due.exclude(
            result_snapshot__status="failed",
            result_snapshot__started_at__gt=retry_before,
        )
    failure_priority = Case(
        When(result_snapshot__status="failed", then=Value(1)),
        default=Value(0),
        output_field=IntegerField(),
    )
    event_ids = list(
        due.order_by(failure_priority, "updated_at").values_list("pk", flat=True)[:limit]
    )
    summary = {
        "attempted": 0,
        "published": 0,
        "failed": 0,
        "skipped": 0,
    }
    for event_id in event_ids:
        result = recompute_event_results(event_id, now=current_time)
        if not result["attempted"]:
            summary["skipped"] += 1
            continue
        summary["attempted"] += 1
        if result["published"]:
            summary["published"] += 1
        elif result["status"] == "failed":
            summary["failed"] += 1
        else:
            summary["skipped"] += 1
    return summary
