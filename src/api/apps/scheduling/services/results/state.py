from __future__ import annotations

from django.db import transaction

from apps.scheduling.models import Event, EventResultSnapshot
from apps.scheduling.services.ranking.recommendations import RECOMMENDATION_RULE_VERSION


def _snapshot_defaults(event: Event) -> dict:
    return {
        "requested_revision": event.results_revision,
        "computed_revision": 0,
        "status": "refreshing",
        "payload": {},
    }


def _ranking_rule_is_outdated(snapshot: EventResultSnapshot) -> bool:
    """Whether a published payload was ranked by an older recommendation rule.

    Such a payload (for example one listing ten windows padded with 0% ones)
    is recomputed without advancing the event revision. A payload with no
    basis at all was never ranked, so it is left alone, and a newer rule's
    payload is never downgraded (a worker may deploy ahead of the web).
    """

    payload = snapshot.payload if isinstance(snapshot.payload, dict) else {}
    basis = payload.get("recommendationBasis")
    if not isinstance(basis, dict):
        return False
    version = basis.get("ruleVersion")
    return not (
        isinstance(version, int)
        and not isinstance(version, bool)
        and version >= RECOMMENDATION_RULE_VERSION
    )


def ensure_result_snapshot(event: Event) -> EventResultSnapshot:
    """Return an event snapshot and reconcile it with the event's current revision.

    A fresh snapshot ranked by an older recommendation rule goes back to
    refreshing too, so the result worker republishes it at the same revision.
    """

    with transaction.atomic():
        snapshot, _created = EventResultSnapshot.objects.select_for_update().get_or_create(
            event=event,
            defaults=_snapshot_defaults(event),
        )
        if snapshot.requested_revision < event.results_revision:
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
        elif snapshot.status == EventResultSnapshot.Status.FRESH and _ranking_rule_is_outdated(
            snapshot
        ):
            snapshot.status = EventResultSnapshot.Status.REFRESHING
            snapshot.save(update_fields=["status", "updated_at"])
        return snapshot
