import { useState } from "react";

// A mixed box goes to all, then none, then back to mixed; a box that started
// out uniform just toggles.
export function cycle(current, original) {
  if (current === "mixed") return "all";
  if (current === "all") return "none";
  return original === "mixed" ? "mixed" : "all";
}

export function useGroupSelection({ state, groups, counts }) {
  const original = {
    allGroups: state?.allGroups ?? "none",
    byGroup: state?.byGroup ?? {},
  };
  const [draft, setDraft] = useState(() => ({
    allGroups: original.allGroups,
    byGroup: { ...original.byGroup },
  }));
  const [created, setCreated] = useState([]);

  const allGroups = [...groups, ...created];
  const total = counts?.total ?? 1;
  const everyOn = draft.allGroups === "all";

  const stateOf = (groupId) => draft.byGroup[groupId] ?? "none";
  const originalOf = (groupId) => original.byGroup[groupId] ?? "none";
  const countOf = (value, mixedCount) =>
    value === "all" ? total : value === "none" ? 0 : (mixedCount ?? 0);

  const addGroupIds = [];
  const removeGroupIds = [];
  allGroups.forEach((group) => {
    const next = stateOf(group.id);
    if (next === originalOf(group.id) || next === "mixed") return;
    (next === "all" ? addGroupIds : removeGroupIds).push(group.id);
  });
  const updates = {};
  if (addGroupIds.length) updates.addGroupIds = addGroupIds;
  if (removeGroupIds.length) updates.removeGroupIds = removeGroupIds;
  if (draft.allGroups !== original.allGroups && draft.allGroups !== "mixed")
    updates.allGroups = draft.allGroups === "all";
  const hasChanges = Object.keys(updates).length > 0;

  const toggleGroup = (groupId) =>
    setDraft((current) => ({
      ...current,
      byGroup: {
        ...current.byGroup,
        [groupId]: cycle(
          current.byGroup[groupId] ?? "none",
          originalOf(groupId),
        ),
      },
    }));

  return {
    original,
    draft,
    setDraft,
    setCreated,
    allGroups,
    total,
    everyOn,
    stateOf,
    countOf,
    updates,
    hasChanges,
    toggleGroup,
  };
}
