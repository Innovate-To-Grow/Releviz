import { useState } from "react";
import { patchRosterBulk } from "@/lib/api/roster";

// Bulk changes to more people than fit on one page are confirmed first.
const BULK_CONFIRM_ABOVE = 25;

export function useBulkChanges({
  getToken,
  event,
  notices,
  onResultsInvalidated,
  listing,
  selection,
  query,
  dialogs,
}) {
  const { toastSuccess, toastFailure } = notices;
  const { loadRoster } = listing;
  const { selectionSelector, selectedCount } = selection;
  const { selectAllMode } = query;
  const { setBulkConfirm, bulkConfirm } = dialogs;

  const [bulkBusy, setBulkBusy] = useState(false);

  const runBulk = async (target, updates, describe) => {
    setBulkBusy(true);
    try {
      const token = await getToken();
      const data = await patchRosterBulk(
        event.code,
        { ...target, updates, idempotencyKey: crypto.randomUUID() },
        token,
      );
      toastSuccess(describe(data.updatedCount ?? data.matchedCount ?? 0));
      if (data.resultsRevision !== undefined)
        onResultsInvalidated?.(data.resultsRevision);
      await loadRoster();
      return true;
    } catch (requestError) {
      toastFailure(requestError.message || "Unable to apply this change.");
      return false;
    } finally {
      setBulkBusy(false);
    }
  };

  // A change to the selection: confirmed first when it reaches beyond a
  // page's worth of people.
  const runSelectionBulk = (updates, describe) => {
    const action = () => runBulk(selectionSelector(), updates, describe);
    if (selectAllMode || selectedCount > BULK_CONFIRM_ABOVE) {
      setBulkConfirm({ count: selectedCount, action });
    } else void action();
  };

  const confirmBulk = async () => {
    const { action } = bulkConfirm;
    setBulkConfirm(null);
    await action();
  };

  return { bulkBusy, runSelectionBulk, confirmBulk };
}
