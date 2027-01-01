from __future__ import annotations

import uuid
from datetime import timedelta

from django.conf import settings
from django.db import transaction

from apps.scheduling.models import Event, EventResultSnapshot
from apps.scheduling.services.results.state import _ranking_rule_is_outdated, _snapshot_defaults

RESULT_LOCK_TIMEOUT = timedelta(seconds=settings.RESULT_SNAPSHOT_LOCK_TIMEOUT_SECONDS)

RESULT_FAILURE_RETRY_DELAY = timedelta(seconds=settings.RESULT_FAILURE_RETRY_DELAY_SECONDS)


def _claim_result_snapshot(event_id, *, now, force: bool):
    stale_before = now - RESULT_LOCK_TIMEOUT
    with transaction.atomic():
        event = Event.objects.select_for_update().filter(pk=event_id).first()
        if event is None:
            return None, None, None
        snapshot, _created = EventResultSnapshot.objects.select_for_update().get_or_create(
            event=event,
            defaults=_snapshot_defaults(event),
        )
        has_active_lock = (
            snapshot.lock_token is not None
            and snapshot.locked_at is not None
            and snapshot.locked_at > stale_before
        )
        if has_active_lock:
            return event, snapshot, None
        if (
            not force
            and snapshot.computed_revision >= event.results_revision
            and not _ranking_rule_is_outdated(snapshot)
        ):
            if snapshot.status != "fresh" or snapshot.requested_revision != event.results_revision:
                snapshot.status = "fresh"
                snapshot.requested_revision = event.results_revision
                snapshot.last_error = ""
                snapshot.locked_at = None
                snapshot.lock_token = None
                snapshot.save(
                    update_fields=[
                        "status",
                        "requested_revision",
                        "last_error",
                        "locked_at",
                        "lock_token",
                        "updated_at",
                    ]
                )
            return event, snapshot, None

        token = uuid.uuid4()
        snapshot.requested_revision = event.results_revision
        snapshot.status = "refreshing"
        snapshot.started_at = now
        snapshot.last_error = ""
        snapshot.locked_at = now
        snapshot.lock_token = token
        snapshot.save(
            update_fields=[
                "requested_revision",
                "status",
                "started_at",
                "last_error",
                "locked_at",
                "lock_token",
                "updated_at",
            ]
        )
        return event, snapshot, token
