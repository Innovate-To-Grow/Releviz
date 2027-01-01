"""Lookup, pagination, and write-guard helpers for the roster views."""

import math

from rest_framework.response import Response

from apps.scheduling.models import Event, EventResultSnapshot, RosterImportBatch
from apps.scheduling.services.events import response_write_error
from apps.scheduling.services.roster_imports import RosterImportError


def error_response(exc: RosterImportError):
    return Response({"error": str(exc), **exc.extra}, status=exc.status_code)


def event_for_organizer(request, *, lock=False):
    code = str(request.query_params.get("code") or "").strip().upper()
    if not code:
        return None, Response({"error": "code is required"}, status=400)
    query = Event.objects.select_for_update() if lock else Event.objects
    event = query.filter(code=code).first()
    if event is None:
        return None, Response({"error": "Event not found"}, status=404)
    if event.organizer_id != request.user.pk:
        return None, Response(
            {"error": "Only the organizer can manage participants"},
            status=403,
        )
    return event, None


def roster_write_error(event):
    write_error = response_write_error(event)
    if write_error:
        return Response({"error": write_error}, status=409)
    return None


def batch_for_event(event, import_id):
    return RosterImportBatch.objects.filter(pk=import_id, event=event).first()


def pagination(request, *, default=50, maximum=100):
    try:
        page = int(request.query_params.get("page", 1))
        page_size = int(request.query_params.get("pageSize", default))
    except (TypeError, ValueError) as exc:
        raise RosterImportError("page and pageSize must be positive integers.") from exc
    if page < 1 or page_size < 1 or page_size > maximum:
        raise RosterImportError(
            f"page must be positive and pageSize must be between 1 and {maximum}."
        )
    return page, page_size


def page_payload(*, page, page_size, total):
    return {
        "page": page,
        "pageSize": page_size,
        "total": total,
        "pages": math.ceil(total / page_size) if total else 0,
    }


def parse_weight(value):
    try:
        parsed = float(value)
    except (TypeError, ValueError) as exc:
        raise RosterImportError("weight must be between 0 and 1.") from exc
    if not math.isfinite(parsed) or parsed < 0 or parsed > 1:
        raise RosterImportError("weight must be between 0 and 1.")
    return parsed


def mark_results_dirty(event: Event) -> int:
    event.results_revision += 1
    event.save(update_fields=["results_revision", "updated_at"])
    EventResultSnapshot.objects.update_or_create(
        event=event,
        defaults={
            "requested_revision": event.results_revision,
            "status": EventResultSnapshot.Status.REFRESHING,
            "last_error": "",
        },
    )
    return event.results_revision
