from django.db.models import Exists, OuterRef, Q

from apps.scheduling.models import Participant
from apps.scheduling.services.roster_imports import RosterImportError
from apps.scheduling.services.roster_queries.records import DELIVERY_FAILED, DELIVERY_QUEUED

UNGROUPED_FILTER = "__ungrouped__"

INVITATION_STATUS_ALIASES = {
    "not_sent": "not_sent",
    "sent": "sent",
    "accepted": "accepted",
    "invited": "sent",
    "opened": "sent",
    "submitted": "accepted",
}

# ``invitationStatus`` values that select on the delivery state instead.
INVITATION_DELIVERY_FILTERS = {DELIVERY_QUEUED, DELIVERY_FAILED}


def boolean_query(value, label):
    normalized = str(value if value is not None else "").strip().lower()
    if normalized in {"true", "1", "yes"}:
        return True
    if normalized in {"false", "0", "no"}:
        return False
    raise RosterImportError(f"{label} must be true or false.")


def membership_exists(**filters):
    """``Exists`` over the membership rows of the participant being filtered.

    A subquery keeps the roster to one row per person, so counts, aggregates,
    and slicing stay correct however many groups someone belongs to.
    """

    return Exists(
        Participant.groups.through.objects.filter(participant_id=OuterRef("pk"), **filters)
    )


def group_filter(group):
    """Rows matching a ``group`` filter value: a name, or ``__ungrouped__``."""

    if group == UNGROUPED_FILTER:
        return Q(all_groups=False) & ~membership_exists()
    return Q(all_groups=True) | membership_exists(participantgroup__name__iexact=group)


def apply_roster_filters(queryset, params):
    search = str(params.get("search") or "").strip()
    if search:
        queryset = queryset.filter(
            Q(participant_name__icontains=search)
            | Q(roster_email__icontains=search)
            | membership_exists(participantgroup__name__icontains=search)
            | Q(contact_phone__icontains=search)
        )
    group = params.get("group")
    if group is not None and str(group) != "":
        queryset = queryset.filter(group_filter(str(group).strip()))
    if params.get("submitted") not in {None, ""}:
        queryset = queryset.filter(submitted=boolean_query(params.get("submitted"), "submitted"))
    if params.get("included") not in {None, ""}:
        queryset = queryset.filter(
            roster_included=boolean_query(params.get("included"), "included")
        )
    invitation_status = str(params.get("invitationStatus") or "").strip()
    if invitation_status in INVITATION_DELIVERY_FILTERS:
        queryset = queryset.filter(roster_invitation_delivery=invitation_status)
    elif invitation_status:
        if invitation_status not in INVITATION_STATUS_ALIASES:
            raise RosterImportError("invitationStatus is invalid.")
        queryset = queryset.filter(
            roster_invitation_status=INVITATION_STATUS_ALIASES[invitation_status]
        )
    account_access = str(params.get("accountAccess") or "").strip()
    if account_access:
        if account_access not in {"temporary", "full"}:
            raise RosterImportError("accountAccess is invalid.")
        queryset = queryset.filter(member__access_level=account_access)
    return queryset
