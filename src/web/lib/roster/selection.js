export function describeSelection({ count, mode = "page", notOnPage = 0 }) {
  let text = `${count} selected`;
  if (mode === "all") text += " · everyone matching the filter";
  else if (notOnPage > 0) text += ` · ${notOnPage} not on this page`;
  return text;
}

// Membership diff for PATCH: `current` and `next` are
// { allGroups: boolean, groupIds: number[] }. Empty lists and an unchanged
// allGroups flag are left out so the request carries only real changes.
export function buildGroupUpdates(current, next) {
  const before = new Set(current?.groupIds ?? []);
  const after = new Set(next?.groupIds ?? []);
  const updates = {};
  const addGroupIds = [...after].filter((id) => !before.has(id));
  const removeGroupIds = [...before].filter((id) => !after.has(id));
  if (addGroupIds.length) updates.addGroupIds = addGroupIds;
  if (removeGroupIds.length) updates.removeGroupIds = removeGroupIds;
  if (Boolean(next?.allGroups) !== Boolean(current?.allGroups))
    updates.allGroups = Boolean(next?.allGroups);
  return updates;
}

export function peopleCount(count) {
  return `${count} ${count === 1 ? "person" : "people"}`;
}

// Group picker state for the selected rows on a page: per group (and for the
// every-group flag) whether all, none or some of them are members, with the
// member counts shown beside each box.
export function pickerStateFromRows(rows = [], groups = []) {
  const total = rows.length;
  const stateOf = (count) =>
    total === 0 || count === 0 ? "none" : count === total ? "all" : "mixed";
  const everyGroup = rows.filter((row) => Boolean(row.allGroups)).length;
  const state = { allGroups: stateOf(everyGroup), byGroup: {} };
  const counts = { total, allGroups: everyGroup, byGroup: {} };
  groups.forEach((group) => {
    const count = rows.filter((row) =>
      (row.groups ?? []).some((member) => member.id === group.id),
    ).length;
    counts.byGroup[group.id] = count;
    state.byGroup[group.id] = stateOf(count);
  });
  return { state, counts };
}

// Picker state when the selection reaches beyond the page (select-all mode):
// nothing is known about everyone, so every box starts mixed.
export function mixedPickerState(groups = []) {
  return {
    allGroups: "mixed",
    byGroup: Object.fromEntries(groups.map((group) => [group.id, "mixed"])),
  };
}

// The rows of the Manage groups panel from the listing's `stats.groups`: the
// named groups and the trailing ungrouped bucket. A group whose members are
// only partly counted comes back with `included: null` and no count, which
// the panel shows as "Some" (`includedCount: null`).
export function groupPanelRows(groups = []) {
  const named = [];
  let ungrouped = { count: 0, weight: null, includedCount: 0 };
  (Array.isArray(groups) ? groups : []).forEach((group) => {
    if (!group || typeof group !== "object") return;
    const count = Number(group.count || 0);
    const row = {
      id: group.id ?? null,
      name: group.name || "",
      count,
      weight: group.weight ?? null,
      includedCount:
        group.included === true
          ? count
          : group.included === false || count === 0
            ? 0
            : null,
    };
    if (row.id === null || row.name === "") {
      ungrouped = {
        count: row.count,
        weight: row.weight,
        includedCount: row.includedCount,
      };
    } else named.push(row);
  });
  return { groups: named, ungrouped };
}
