from django.utils import timezone

from apps.scheduling.endpoints.roster.helpers import mark_results_dirty, parse_weight
from apps.scheduling.models import Participant, Weight
from apps.scheduling.services.roster_groups import (
    MAX_GROUPS_PER_CELL,
    TOO_MANY_GROUPS_MESSAGE,
    parse_group_cell,
    update_memberships,
    validate_group_names,
)
from apps.scheduling.services.roster_imports import RosterImportError
from apps.scheduling.services.roster_queries.filters import boolean_query


def _group_name_list(updates, key) -> list[str]:
    value = updates.get(key)
    if not isinstance(value, list) or not all(isinstance(name, str) for name in value):
        raise RosterImportError(f"{key} must be an array of group names.")
    if len(value) > MAX_GROUPS_PER_CELL:
        raise RosterImportError(TOO_MANY_GROUPS_MESSAGE)
    return value


def apply_bulk_updates(event, participants, selected_ids, updates):
    # Validate every update before the first write. A cell replaces
    # the memberships and the flag (blank clears both); add/remove
    # adjust them; an explicit allGroups wins over the cell's flag.
    replace = None
    if "group" in updates or "groupName" in updates:
        replace = parse_group_cell(updates.get("group", updates.get("groupName")))
    add_names = ()
    if "addGroups" in updates:
        add_names = validate_group_names(_group_name_list(updates, "addGroups"))
    remove_names = ()
    if "removeGroups" in updates:
        remove_names = _group_name_list(updates, "removeGroups")
    all_groups_value = (
        boolean_query(updates.get("allGroups"), "allGroups") if "allGroups" in updates else None
    )
    group_supplied = (
        replace is not None
        or "addGroups" in updates
        or "removeGroups" in updates
        or all_groups_value is not None
    )
    weight_supplied = "weight" in updates
    included_supplied = "included" in updates
    new_weight = parse_weight(updates.get("weight")) if weight_supplied else None
    new_included = boolean_query(updates.get("included"), "included") if included_supplied else None

    weights = {
        weight.participant_id: weight
        for weight in Weight.objects.select_for_update().filter(
            event=event,
            participant_id__in=selected_ids,
        )
    }
    # One membership pass for the whole selection; the service
    # persists ``all_groups`` and updates the instances in memory.
    membership_changed = (
        update_memberships(
            event=event,
            participants=participants,
            replace=replace,
            add=add_names,
            remove=remove_names,
            all_groups=all_groups_value,
        )
        if group_supplied
        else set()
    )
    changed_participants = []
    new_weights = []
    changed_weights = []
    # Results never read groups, so only weight edits dirty them.
    results_changed = False
    now = timezone.now()
    for participant in participants:
        participant_changed = participant.pk in membership_changed
        if weight_supplied or included_supplied:
            weight = weights.get(participant.pk)
            weight_is_new = weight is None
            if weight_is_new:
                weight = Weight(event=event, participant=participant)
            candidate_weight = new_weight if weight_supplied else float(weight.weight)
            candidate_included = new_included if included_supplied else bool(weight.included)
            if (
                weight_is_new
                or float(weight.weight) != candidate_weight
                or weight.included != candidate_included
            ):
                weight.weight = candidate_weight
                weight.included = candidate_included
                (new_weights if weight_is_new else changed_weights).append(weight)
                results_changed = True
                participant_changed = True
        if participant_changed:
            participant.version += 1
            # bulk_update skips auto_now, so stamp the edit by hand.
            participant.updated_at = now
            changed_participants.append(participant)

    if changed_participants:
        Participant.objects.bulk_update(
            changed_participants,
            ["all_groups", "version", "updated_at"],
        )
    if new_weights:
        Weight.objects.bulk_create(new_weights)
    if changed_weights:
        Weight.objects.bulk_update(
            changed_weights,
            ["weight", "included", "updated_at"],
        )
    revision = mark_results_dirty(event) if results_changed else event.results_revision
    return changed_participants, revision
