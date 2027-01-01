from django.db import IntegrityError, transaction
from django.db.models import F, Q, Value
from django.db.models.functions import Lower
from django.utils import timezone

from apps.scheduling.models import Event, Participant, ParticipantGroup
from apps.scheduling.services.roster.errors import RosterImportError
from apps.scheduling.services.roster_groups.cells import validate_group_name


def _lock_event(event: Event) -> Event:
    return Event.objects.select_for_update().get(pk=event.pk)


def _find_group(event: Event, name: str, *, exclude_pk=None):
    # Compare through the database's own LOWER() so the lookup agrees with
    # the one_group_name_per_event constraint on every character.
    query = event.participant_groups.annotate(name_key=Lower("name")).filter(
        name_key=Lower(Value(name))
    )
    if exclude_pk is not None:
        query = query.exclude(pk=exclude_pk)
    return query.first()


def _duplicate_error(name: str) -> RosterImportError:
    return RosterImportError(f"A group named {name} already exists.", status_code=409)


def _create_group(event: Event, name: str) -> tuple[ParticipantGroup, bool]:
    """Insert a group, or return the row that already owns the name.

    The savepoint turns a constraint violation (a case variant the Python
    comparison missed, or a concurrent insert) into a plain lookup.
    """

    try:
        with transaction.atomic():
            return ParticipantGroup.objects.create(event=event, name=name), True
    except IntegrityError:
        existing = _find_group(event, name)
        if existing is None:
            raise
        return existing, False


def _bump_versions(group: ParticipantGroup) -> None:
    """Advance the version of everyone whose ``group`` string the change alters."""

    Participant.objects.filter(event=group.event).filter(
        Q(groups=group) | Q(all_groups=True)
    ).update(version=F("version") + 1, updated_at=timezone.now())


@transaction.atomic
def create_group(*, event: Event, name) -> ParticipantGroup:
    event = _lock_event(event)
    normalized = validate_group_name(name)
    existing = _find_group(event, normalized)
    if existing is not None:
        raise _duplicate_error(existing.name)
    group, created = _create_group(event, normalized)
    if not created:
        raise _duplicate_error(group.name)
    return group


@transaction.atomic
def rename_group(*, group: ParticipantGroup, name) -> ParticipantGroup:
    """Rename in place; a clash with another group is refused, never merged."""

    _lock_event(group.event)
    normalized = validate_group_name(name)
    clash = _find_group(group.event, normalized, exclude_pk=group.pk)
    if clash is not None:
        raise _duplicate_error(clash.name)
    if group.name == normalized:
        return group
    try:
        with transaction.atomic():
            group.name = normalized
            group.save(update_fields=["name", "updated_at"])
    except IntegrityError as exc:
        group.refresh_from_db(fields=["name"])
        clash = _find_group(group.event, normalized, exclude_pk=group.pk)
        raise _duplicate_error(clash.name if clash else normalized) from exc
    _bump_versions(group)
    return group


@transaction.atomic
def delete_group(*, group: ParticipantGroup) -> None:
    """Drop the group and its memberships; the people stay on the roster."""

    _lock_event(group.event)
    _bump_versions(group)
    group.delete()


@transaction.atomic
def ensure_groups(*, event: Event, names) -> list[ParticipantGroup]:
    """Return the event's group for each name, creating the missing ones.

    Lookups are case-insensitive, so a later spelling reuses the existing
    group instead of creating a case variant.
    """

    event = _lock_event(event)
    by_key = {group.name.lower(): group for group in event.participant_groups.all()}
    groups = []
    for name in names:
        normalized = validate_group_name(name)
        key = normalized.lower()
        group = by_key.get(key)
        if group is None:
            group = _find_group(event, normalized) or _create_group(event, normalized)[0]
            by_key[key] = group
            by_key[group.name.lower()] = group
        groups.append(group)
    return groups
