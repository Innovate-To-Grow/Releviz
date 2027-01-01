from collections import defaultdict

from django.db.models import Count, Q

from apps.scheduling.models import Participant
from apps.scheduling.payloads.participants import participant_memberships
from apps.scheduling.permissions import organizer_may_edit_response
from apps.scheduling.services.roster.people import email_change_allowed


def participant_summary(participant) -> dict:
    account_access = getattr(participant.member, "access_level", "full")
    is_organizer = participant.member_id == participant.event.organizer_id
    return {
        "id": str(participant.pk),
        "participantId": str(participant.pk),
        "memberId": str(participant.member_id),
        "name": participant.participant_name,
        "email": str(getattr(participant, "roster_email", "") or "").lower(),
        "phone": participant.contact_phone,
        **participant_memberships(participant),
        "weight": float(getattr(participant, "roster_weight", 1.0)),
        "included": bool(getattr(participant, "roster_included", True)),
        "submitted": participant.submitted,
        "accountAccess": account_access,
        "organizerManaged": participant.organizer_managed,
        "canOrganizerEditAvailability": organizer_may_edit_response(participant),
        # The organizer's own row: they answer for themselves under their account.
        "isOrganizer": is_organizer,
        "canOrganizerEditEmail": email_change_allowed(
            participant,
            invitation_accepted=getattr(participant, "roster_invitation_accepted", None)
            is not None,
            has_session=bool(getattr(participant, "roster_signed_in", False)),
        ),
        "invitationStatus": getattr(participant, "roster_invitation_status", "not_sent"),
        # "queued" while an invitation email waits to go out, "failed" once
        # delivery was given up on, otherwise null.
        "invitationDelivery": getattr(participant, "roster_invitation_delivery", None),
        "version": participant.version,
    }


def _group_entry(group_id, name, member_ids, weights, included) -> dict:
    # The weight and the included flag shared by everyone counted in the
    # group, each ``None`` when they differ (or nobody is counted).
    shared = {weights[pk] for pk in member_ids}
    shared_included = {included[pk] for pk in member_ids}
    return {
        "id": group_id,
        "name": name,
        "count": len(member_ids),
        "weight": float(shared.pop()) if len(shared) == 1 else None,
        "included": shared_included.pop() if len(shared_included) == 1 else None,
    }


def group_stats(event, queryset) -> list[dict]:
    """Every group of the event with its head count and what its members share.

    Groups are listed in name order, empty ones included. A person counts
    once in each group they belong to, and someone flagged ``all_groups``
    counts in every group. When anyone belongs to no group at all, an
    ungrouped row (``id`` and ``name`` empty) closes the list.
    """

    weights = {}
    included = {}
    everywhere = set()
    for row in queryset.values("pk", "roster_weight", "roster_included", "all_groups"):
        weights[row["pk"]] = row["roster_weight"]
        included[row["pk"]] = bool(row["roster_included"])
        if row["all_groups"]:
            everywhere.add(row["pk"])
    members = defaultdict(set)
    memberships = Participant.groups.through.objects.filter(
        participantgroup__event=event
    ).values_list("participant_id", "participantgroup_id")
    for participant_id, group_id in memberships:
        if participant_id in weights:
            members[group_id].add(participant_id)

    stats = [
        _group_entry(group.pk, group.name, members[group.pk] | everywhere, weights, included)
        for group in event.participant_groups.all()
    ]
    ungrouped = set(weights) - everywhere - set().union(*members.values())
    if ungrouped:
        stats.append(_group_entry(None, "", ungrouped, weights, included))
    return stats


def roster_totals(queryset, **counts) -> dict:
    """Head counts of ``queryset`` in one query.

    Always the five shared keys (``total``, ``submitted``, ``notSubmitted``,
    ``included``, ``excluded``); ``counts`` adds further ``Count`` aggregates
    under their own names.
    """

    totals = queryset.aggregate(
        total=Count("pk"),
        submitted=Count("pk", filter=Q(submitted=True)),
        included=Count("pk", filter=Q(roster_included=True)),
        **counts,
    )
    return {
        **totals,
        "notSubmitted": totals["total"] - totals["submitted"],
        "excluded": totals["total"] - totals["included"],
    }


def roster_stats(event, queryset, *, groups_queryset=None) -> dict:
    totals = roster_totals(queryset)
    # Totals follow the active filters; the group list always describes the
    # whole roster so organizers can manage groups while a filter is on.
    groups = group_stats(event, queryset if groups_queryset is None else groups_queryset)
    return {
        "total": totals["total"],
        "submitted": totals["submitted"],
        "notSubmitted": totals["notSubmitted"],
        "included": totals["included"],
        "excluded": totals["excluded"],
        "groups": groups,
    }
