from collections import defaultdict

from django.db import transaction
from django.utils import timezone

from apps.scheduling.models import Event, Participant
from apps.scheduling.services.roster_groups.definitions import _lock_event, ensure_groups


def memberships_differ(*, participant: Participant, all_groups: bool, names) -> bool:
    """Whether applying ``(all_groups, names)`` would change the person's groups."""

    if bool(all_groups) != participant.all_groups:
        return True
    current = {group.name.lower() for group in participant.groups.all()}
    return {str(name).strip().lower() for name in names} != current


def _write_memberships(plans, *, widen: bool = False) -> set[int]:
    """Apply ``(participant, target_group_ids, all_groups)`` plans; returns changed ids.

    With ``widen`` a plan only ever adds: its ids join the current memberships
    and its flag cannot clear one that is already set.
    """

    through = Participant.groups.through
    current = defaultdict(set)
    row_ids = {}
    memberships = through.objects.filter(
        participant_id__in=[participant.pk for participant, _ids, _flag in plans]
    ).values_list("pk", "participant_id", "participantgroup_id")
    for row_id, participant_id, group_id in memberships:
        current[participant_id].add(group_id)
        row_ids[(participant_id, group_id)] = row_id

    changed = set()
    new_rows = []
    dropped_rows = []
    flag_updates = {True: [], False: []}
    for participant, target, flag in plans:
        if widen:
            target = target | current[participant.pk]
            flag = flag or participant.all_groups
        added = target - current[participant.pk]
        dropped = current[participant.pk] - target
        if added or dropped or flag != participant.all_groups:
            changed.add(participant.pk)
        new_rows.extend(
            through(participant_id=participant.pk, participantgroup_id=group_id)
            for group_id in added
        )
        dropped_rows.extend(row_ids[(participant.pk, group_id)] for group_id in dropped)
        if flag != participant.all_groups:
            participant.all_groups = flag
            flag_updates[flag].append(participant.pk)
    if dropped_rows:
        through.objects.filter(pk__in=dropped_rows).delete()
    if new_rows:
        through.objects.bulk_create(new_rows)
    now = timezone.now()
    for flag, participant_ids in flag_updates.items():
        if participant_ids:
            Participant.objects.filter(pk__in=participant_ids).update(
                all_groups=flag, updated_at=now
            )
    return changed


@transaction.atomic
def update_memberships(
    *,
    event: Event,
    participants,
    replace: tuple[bool, list] | None = None,
    add=(),
    remove=(),
    all_groups: bool | None = None,
) -> set[int]:
    """Edit several people's memberships at once; returns the changed participant ids.

    ``replace`` is a parsed cell ``(all_groups, names)`` that overwrites both
    the memberships and the flag (a blank cell clears both). ``add`` names are
    created when missing, ``remove`` names that do not exist are ignored, and
    an explicit ``all_groups`` wins over the flag in ``replace``. Every
    participant instance is updated in memory; ``all_groups`` is persisted here.
    """

    participants = list(participants)
    if not participants:
        return set()
    event = _lock_event(event)
    replace_names = list(replace[1]) if replace is not None else []
    resolved = ensure_groups(event=event, names=[*replace_names, *add])
    replace_ids = {group.pk for group in resolved[: len(replace_names)]}
    add_ids = {group.pk for group in resolved[len(replace_names) :]}
    by_key = {group.name.lower(): group for group in event.participant_groups.all()}
    remove_ids = {
        by_key[key].pk
        for key in {str(name if name is not None else "").strip().lower() for name in remove}
        if key in by_key
    }

    plans = []
    current = defaultdict(set)
    for participant_id, group_id in Participant.groups.through.objects.filter(
        participant_id__in=[participant.pk for participant in participants]
    ).values_list("participant_id", "participantgroup_id"):
        current[participant_id].add(group_id)
    for participant in participants:
        target = set(current[participant.pk])
        flag = participant.all_groups
        if replace is not None:
            flag = bool(replace[0])
            target = set(replace_ids)
        target |= add_ids
        target -= remove_ids
        if all_groups is not None:
            flag = bool(all_groups)
        plans.append((participant, target, flag))
    return _write_memberships(plans)


@transaction.atomic
def add_memberships(*, event: Event, assignments) -> set[int]:
    """Add each cell to the person's memberships from ``(participant, (all_groups, names))``.

    Used by the roster import, where every row carries its own cell. A cell
    only widens what a person is in: its names join the current memberships
    and ``ALL`` sets the flag without clearing explicit ones, so importing a
    second sheet never removes what an earlier one set. Missing groups are
    created once for the whole batch; returns the changed ids.
    """

    assignments = list(assignments)
    if not assignments:
        return set()
    event = _lock_event(event)
    all_names = [name for _participant, (_flag, names) in assignments for name in names]
    resolved = iter(ensure_groups(event=event, names=all_names))
    plans = [
        (participant, {next(resolved).pk for _name in names}, bool(flag))
        for participant, (flag, names) in assignments
    ]
    return _write_memberships(plans, widen=True)


def set_participant_groups(*, participant: Participant, all_groups: bool, names) -> bool:
    """Replace the memberships and the ``all_groups`` flag; True when anything changed."""

    return bool(
        update_memberships(
            event=participant.event,
            participants=[participant],
            replace=(all_groups, list(names)),
        )
    )


def add_participant_groups(*, participant: Participant, names) -> bool:
    return bool(
        update_memberships(event=participant.event, participants=[participant], add=list(names))
    )


def remove_participant_groups(*, participant: Participant, names) -> bool:
    """Drop the named memberships; unknown names are ignored."""

    return bool(
        update_memberships(event=participant.event, participants=[participant], remove=list(names))
    )
