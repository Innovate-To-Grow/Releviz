import { useState } from "react";
import { deleteRosterParticipant } from "@/lib/api/roster";

export function useRemovePerson({
  dialogs,
  getToken,
  event,
  query,
  changes,
  listing,
  onResultsInvalidated,
  notices,
}) {
  const { removeTarget, setRemoveTarget, setOpenPanel } = dialogs;
  const { setSelectedIds } = query;
  const { clearConflict } = changes;
  const { applyGroupStats, loadRoster } = listing;
  const { toastSuccess, toastFailure } = notices;

  const [removeBusy, setRemoveBusy] = useState(false);

  const confirmRemove = async () => {
    const target = removeTarget;
    if (!target || removeBusy) return;
    setRemoveBusy(true);
    try {
      const token = await getToken();
      const data = await deleteRosterParticipant(event.code, target.id, token);
      setRemoveTarget(null);
      setSelectedIds((current) => {
        const next = new Set(current);
        next.delete(target.id);
        return next;
      });
      clearConflict(target.id);
      setOpenPanel((current) =>
        current?.type === "person" && current.id === target.id ? null : current,
      );
      if (Array.isArray(data?.groups)) applyGroupStats(data.groups);
      onResultsInvalidated?.(data?.resultsRevision);
      await loadRoster();
      toastSuccess(`${target.name} was removed from the event.`);
    } catch (requestError) {
      setRemoveTarget(null);
      toastFailure(requestError.message || `Unable to remove ${target.name}.`);
    } finally {
      setRemoveBusy(false);
    }
  };

  return { removeBusy, confirmRemove };
}
