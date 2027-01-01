import { sendRosterInvitations } from "@/lib/api/roster";
import { invitationToast } from "@/lib/roster/participants";
import {
  previewFromResponse,
  scrollToDelivery,
} from "@/components/roster/delivery/deliveryRequests";

export function invitationActions({
  dialogs,
  getToken,
  event,
  notices,
  onDeliveryRequestChange,
  query,
  listing,
}) {
  const { setSendDialog, sendDialog } = dialogs;
  const { toastSuccess, toastFailure } = notices;
  const { clearSelection } = query;
  const { loadRoster } = listing;

  // Fills the open send dialog's preview for `selector`: the plain one, or
  // the one that emails the already-invited again too. A reply for a
  // dialog that has since closed or moved on is dropped.
  const loadSendPreview = async (selector, resend) => {
    const patch = (changes) =>
      setSendDialog((current) =>
        current && current.selector === selector
          ? { ...current, ...changes }
          : current,
      );
    try {
      const token = await getToken();
      const data = await sendRosterInvitations(
        event.code,
        { ...selector, preview: true, resend },
        token,
      );
      patch({
        [resend ? "resendPreview" : "preview"]: previewFromResponse(data),
      });
    } catch (requestError) {
      patch({
        error: requestError.message || "Unable to check who can be invited.",
      });
    }
  };

  // Opens the send dialog for a selection (`participantIds` or `filter`)
  // and previews who would be emailed, and with what, before anything is
  // sent. `onSettled` hears whether the invitations went out (true) or the
  // dialog closed without sending them (false).
  const openSendDialog = (
    selector,
    { clearSelection: clear = false, onSettled = null } = {},
  ) => {
    setSendDialog({
      selector,
      preview: null,
      resend: false,
      resendPreview: null,
      busy: false,
      error: "",
      clearSelection: clear,
      onSettled,
    });
    void loadSendPreview(selector, false);
  };

  // `Email them again too` shows the email the first person would get with
  // the already-invited counted in; that preview is asked for once.
  const changeResend = (resend) => {
    const { selector, resendPreview } = sendDialog;
    setSendDialog((current) => ({ ...current, resend, error: "" }));
    if (resend && !resendPreview) void loadSendPreview(selector, true);
  };

  const closeSendDialog = (sent) => {
    sendDialog?.onSettled?.(sent);
    setSendDialog(null);
  };

  const confirmSend = async ({ resend }) => {
    const { selector, clearSelection: clear } = sendDialog;
    setSendDialog((current) => ({ ...current, busy: true, error: "" }));
    try {
      const token = await getToken();
      const data = await sendRosterInvitations(
        event.code,
        { ...selector, resend, idempotencyKey: crypto.randomUUID() },
        token,
      );
      toastSuccess(invitationToast(data), {
        label: "View progress",
        onClick: scrollToDelivery,
      });
      if (data.deliveryRequest?.recipientCount > 0) {
        onDeliveryRequestChange?.(data.deliveryRequest);
      }
      closeSendDialog(true);
      if (clear) clearSelection();
      await loadRoster();
    } catch (requestError) {
      if (requestError.status === 429) {
        closeSendDialog(false);
        toastFailure(
          "Too many invitation requests. Try again in a few minutes.",
        );
        return;
      }
      setSendDialog((current) =>
        current
          ? {
              ...current,
              busy: false,
              error: requestError.message || "Unable to send invitations.",
            }
          : current,
      );
    }
  };

  return { openSendDialog, changeResend, closeSendDialog, confirmSend };
}
