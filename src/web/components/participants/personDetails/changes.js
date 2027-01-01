import { buildGroupUpdates, formatWeight } from "@/lib/roster/participants";

export function draftFrom(participant) {
  return {
    name: participant.name || "",
    email: participant.organizerManaged ? "" : participant.email || "",
    phone: participant.phone || "",
    included: participant.included !== false,
    weight: formatWeight(participant.weight ?? 1),
    allGroups: Boolean(participant.allGroups),
    groupIds: (participant.groups ?? []).map((group) => group.id),
  };
}

function sameIds(left, right) {
  if (left.length !== right.length) return false;
  const known = new Set(left);
  return right.every((id) => known.has(id));
}

// Only what the organizer touched, normalised the way the API stores it.
export function changesBetween(initial, draft, { canRename, canChangeEmail }) {
  const changes = {};
  const name = draft.name.trim();
  if (canRename && name !== initial.name) changes.name = name;
  const email = draft.email.trim().toLowerCase();
  if (canChangeEmail && email !== initial.email) changes.email = email;
  const phone = draft.phone.trim();
  if (phone !== initial.phone) changes.phone = phone;
  if (draft.included !== initial.included) changes.included = draft.included;
  if (String(draft.weight).trim() !== initial.weight)
    changes.weight = Number(draft.weight);
  if (
    draft.allGroups !== initial.allGroups ||
    !sameIds(initial.groupIds, draft.groupIds)
  )
    Object.assign(
      changes,
      buildGroupUpdates(
        { allGroups: initial.allGroups, groupIds: initial.groupIds },
        { allGroups: draft.allGroups, groupIds: draft.groupIds },
      ),
    );
  return changes;
}
