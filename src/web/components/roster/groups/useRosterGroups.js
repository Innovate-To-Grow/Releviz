import { useState } from "react";
import {
  createRosterGroup,
  deleteRosterGroup,
  includeOnlyRosterGroup,
  patchRosterBulk,
  renameRosterGroup,
} from "@/lib/api/roster";
import { groupNameError } from "@/lib/roster/participants";

export function useRosterGroups({
  getToken,
  event,
  listing,
  notices,
  query,
  onResultsInvalidated,
  dialogs,
  access,
}) {
  const { applyGroupStats, loadRoster } = listing;
  const { toastSuccess, toastFailure } = notices;
  const { group, setGroup, applyFilters, setSelectedIds, setSelectAllMode } =
    query;
  const { setOpenPanel, setNewGroup, newGroup } = dialogs;
  const { mutable } = access;

  const [groupsBusyKey, setGroupsBusyKey] = useState("");

  const [countingEveryone, setCountingEveryone] = useState(false);

  const runGroupAction = async (busyKey, action) => {
    setGroupsBusyKey(busyKey);
    try {
      return await action();
    } finally {
      setGroupsBusyKey("");
    }
  };

  // Creating a group answers with the new group and the recounted stats.
  const createGroup = async (name) => {
    const token = await getToken();
    const data = await createRosterGroup(event.code, { name }, token);
    if (Array.isArray(data?.groups)) applyGroupStats(data.groups);
    else await loadRoster();
    toastSuccess(`Created group ${name}.`);
    return (
      data?.group ||
      data?.groups?.find((entry) => entry.name === name) || { id: null, name }
    );
  };

  const renameGroup = async (entry, nextName) => {
    const token = await getToken();
    const data = await renameRosterGroup(
      event.code,
      entry.id,
      { name: nextName },
      token,
    );
    if (Array.isArray(data?.groups)) applyGroupStats(data.groups);
    toastSuccess(`Renamed ${entry.name} to ${nextName}.`);
    // Changing the filter reloads the roster on its own.
    if (group === entry.name) setGroup(nextName);
    else await loadRoster();
    return true;
  };

  const deleteGroup = async (entry) => {
    const token = await getToken();
    const data = await deleteRosterGroup(event.code, entry.id, token);
    if (Array.isArray(data?.groups)) applyGroupStats(data.groups);
    toastSuccess(`Deleted ${entry.name}.`);
    if (group === entry.name) applyFilters({ group: "" });
    else await loadRoster();
    return true;
  };

  // Group-wide weight and counting are bulk patches keyed by the group name
  // ("" for the people in no group); the roster reloads afterwards so head
  // counts and shared values stay true.
  const groupBulk = async (entry, updates, describe) => {
    const token = await getToken();
    const data = await patchRosterBulk(
      event.code,
      {
        group: entry.id === null ? "" : entry.name,
        updates,
        idempotencyKey: crypto.randomUUID(),
      },
      token,
    );
    toastSuccess(describe(data.updatedCount ?? data.matchedCount ?? 0));
    if (data.resultsRevision !== undefined)
      onResultsInvalidated?.(data.resultsRevision);
    await loadRoster();
    return true;
  };

  const countOnlyGroup = async (entry) => {
    const token = await getToken();
    const data = await includeOnlyRosterGroup(event.code, entry.id, token);
    if (Array.isArray(data?.groups)) applyGroupStats(data.groups);
    toastSuccess(`Only ${entry.name} counts in the results now.`);
    if (data?.resultsRevision !== undefined)
      onResultsInvalidated?.(data.resultsRevision);
    await loadRoster();
    return true;
  };

  const selectGroupPeople = (entry) => {
    setOpenPanel(null);
    applyFilters({ group: entry.name });
    setSelectedIds(new Set());
    setSelectAllMode(true);
  };

  const groupBusyKeyFor = (prefix, entry) =>
    `${prefix}:${entry.id === null ? "ungrouped" : entry.id}`;

  const openNewGroup = () => {
    if (!mutable) return;
    setNewGroup({ name: "", error: "", busy: false });
  };

  const submitNewGroup = async (submitEvent) => {
    submitEvent.preventDefault();
    const message = groupNameError(newGroup.name);
    if (message) {
      setNewGroup((current) => ({ ...current, error: message }));
      return;
    }
    setNewGroup((current) => ({ ...current, busy: true, error: "" }));
    try {
      await createGroup(newGroup.name.trim());
      setNewGroup(null);
    } catch (requestError) {
      setNewGroup((current) => ({
        ...current,
        busy: false,
        error: requestError.message || "Unable to create this group.",
      }));
    }
  };

  const countEveryone = async () => {
    setCountingEveryone(true);
    try {
      const token = await getToken();
      const data = await patchRosterBulk(
        event.code,
        {
          filter: { all: true },
          updates: { included: true },
          idempotencyKey: crypto.randomUUID(),
        },
        token,
      );
      toastSuccess("Everyone counts in the results again.");
      if (data.resultsRevision !== undefined)
        onResultsInvalidated?.(data.resultsRevision);
      await loadRoster();
    } catch (requestError) {
      toastFailure(requestError.message || "Unable to change the results.");
    } finally {
      setCountingEveryone(false);
    }
  };

  return {
    groupsBusyKey,
    countingEveryone,
    runGroupAction,
    createGroup,
    renameGroup,
    deleteGroup,
    groupBulk,
    countOnlyGroup,
    selectGroupPeople,
    groupBusyKeyFor,
    openNewGroup,
    submitNewGroup,
    countEveryone,
  };
}
