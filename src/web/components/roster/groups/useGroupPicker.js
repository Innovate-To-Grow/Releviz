import { useMemo } from "react";
import {
  groupPanelRows,
  mixedPickerState,
  peopleCount,
  pickerStateFromRows,
} from "@/lib/roster/participants";

export function useGroupPicker({ listing, query, dialogs, selection, bulk }) {
  const { stats, statsRef, participants } = listing;
  const { selectedIds, selectAllMode } = query;
  const { setGroupPicker, groupPicker } = dialogs;
  const { selectedCount } = selection;
  const { runSelectionBulk } = bulk;

  const namedGroups = useMemo(
    () =>
      (stats.groups || []).filter(
        (entry) =>
          entry &&
          typeof entry === "object" &&
          entry.id !== null &&
          entry.id !== undefined &&
          entry.name !== "",
      ),
    [stats.groups],
  );
  const groupRows = useMemo(() => groupPanelRows(stats.groups), [stats.groups]);

  // Group names for the bulk endpoint, read from the latest stats so a group
  // created inside the picker is known too.
  const groupNamesFor = (ids = []) =>
    ids
      .map(
        (groupId) =>
          (statsRef.current.groups || []).find((entry) => entry.id === groupId)
            ?.name,
      )
      .filter(Boolean);

  const bulkGroupUpdates = ({ addGroupIds, removeGroupIds, allGroups }) => {
    const updates = {};
    const addGroups = groupNamesFor(addGroupIds);
    const removeGroups = groupNamesFor(removeGroupIds);
    if (addGroups.length) updates.addGroups = addGroups;
    if (removeGroups.length) updates.removeGroups = removeGroups;
    if (typeof allGroups === "boolean") updates.allGroups = allGroups;
    return updates;
  };

  const openSelectionGroupPicker = () => {
    const rows = participants.filter((participant) =>
      selectedIds.has(participant.id),
    );
    const picker = selectAllMode
      ? { state: mixedPickerState(namedGroups), counts: null }
      : pickerStateFromRows(rows, namedGroups);
    setGroupPicker({
      title: `Groups for ${selectedCount} selected people`,
      groups: namedGroups.map(({ id, name }) => ({ id, name })),
      state: picker.state,
      counts: picker.counts,
      onApply: (result) =>
        runSelectionBulk(
          bulkGroupUpdates(result),
          (count) => `Updated groups for ${peopleCount(count)}.`,
        ),
    });
  };

  // The person panel's group picker: resolves with the diff to apply to the
  // panel's draft, or null when the picker is closed without applying.
  const openPersonGroupPicker = (participant, state) =>
    new Promise((resolve) => {
      setGroupPicker({
        title: `Groups for ${participant.name}`,
        groups: namedGroups.map(({ id, name }) => ({ id, name })),
        state,
        counts: null,
        resolve,
      });
    });

  const closeGroupPicker = (result = null) => {
    const picker = groupPicker;
    setGroupPicker(null);
    picker?.resolve?.(result);
    if (result) picker?.onApply?.(result);
  };

  return {
    namedGroups,
    groupRows,
    openSelectionGroupPicker,
    openPersonGroupPicker,
    closeGroupPicker,
  };
}
