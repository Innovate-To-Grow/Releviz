import uuid

from django.db.models import Q

from apps.scheduling.models import Participant
from apps.scheduling.services.roster_imports import RosterImportError


def participant_for_path(event, participant_id, *, lock=False):
    queryset = Participant.objects.select_related("member").filter(event=event)
    if lock:
        queryset = queryset.select_for_update()
    participant_pk, member_id = _participant_identifiers(participant_id)
    identity = Q()
    if participant_pk is not None:
        identity |= Q(pk=participant_pk)
    if member_id is not None:
        identity |= Q(member_id=member_id)
    if not identity:
        return None
    return queryset.filter(identity).first()


def _participant_identifiers(value):
    normalized = str(value or "").strip()
    participant_pk = int(normalized) if normalized.isdecimal() else None
    try:
        member_id = uuid.UUID(normalized)
    except (ValueError, TypeError, AttributeError):
        member_id = None
    return participant_pk, member_id


def participant_identity_query(values):
    participant_pks = []
    member_ids = []
    for value in values:
        participant_pk, member_id = _participant_identifiers(value)
        if participant_pk is None and member_id is None:
            raise RosterImportError("A participant id is invalid.")
        if participant_pk is not None:
            participant_pks.append(participant_pk)
        if member_id is not None:
            member_ids.append(member_id)
    identity = Q()
    if participant_pks:
        identity |= Q(pk__in=participant_pks)
    if member_ids:
        identity |= Q(member_id__in=member_ids)
    return identity
