import { useRef } from "react";
import { rosterImportStatusMessage } from "@/lib/rosterImport/status";
import { invitationDeliveryRequest } from "@/components/roster/delivery/deliveryRequests";

export function useRosterImport({
  query,
  setEvent,
  onDeliveryRequestChange,
  listing,
  onResultsInvalidated,
  dialogs,
  notices,
}) {
  const { clearSelection, setPage } = query;
  const { loadRoster } = listing;
  const { setOpenPanel } = dialogs;
  const { toastSuccess } = notices;

  // The import sheet's outcome, shown as a toast once the sheet closes.
  const importResultRef = useRef("");

  const handleImportCommitted = (data) => {
    const receipt = data?.receipt || {};
    if (receipt.mode === "rebuild") clearSelection();
    if (data?.event) setEvent?.(data.event);
    const nextDeliveryRequest = invitationDeliveryRequest(data);
    if (nextDeliveryRequest) onDeliveryRequestChange?.(nextDeliveryRequest);
    importResultRef.current = rosterImportStatusMessage({
      receipt,
      autoInvitedCount: data?.autoInvitedCount,
      sendInvitations: data?.sendInvitations,
    });
    setPage(1);
    void loadRoster();
    onResultsInvalidated?.();
  };

  const closeImport = () => {
    setOpenPanel(null);
    if (importResultRef.current) {
      toastSuccess(importResultRef.current);
      importResultRef.current = "";
    }
  };

  return { handleImportCommitted, closeImport };
}
