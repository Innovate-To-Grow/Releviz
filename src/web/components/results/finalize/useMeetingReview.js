import { useRef, useState } from "react";
import { confirmFinalMeeting, previewFinalMeeting } from "@/lib/api/events";
import { isCount } from "@/components/results/delivery/emailPreview";
import { isFinalized } from "@/components/results/overview/eventPresentation";

export function useMeetingReview({
  event,
  selection,
  getToken,
  setEvent,
  onDeliveryRequest,
  location,
  recordAttendance,
}) {
  // { error, proposed, recipientCount, email, sample } while the confirmation
  // email is reviewed before finalizing: `proposed` is the meeting the email
  // was asked for, and the one Finalize sends.
  const [finalizeDialog, setFinalizeDialog] = useState(null);
  const [preparing, setPreparing] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState("");
  const [status, setStatus] = useState("");
  const confirmationKey = useRef("");
  // Set by this tab's own successful Finalize meeting (see below).
  const handOffFocus = useRef(false);
  const code = event.code;
  const { startsAt, endsAt, channel } = selection || {};
  // Finalize meeting: asks what the confirmation would say for the meeting as
  // it stands, the location typed included, and opens the review of that
  // email. The dialog finalizes exactly the meeting it was asked about.
  const openFinalize = async () => {
    const proposed = { startsAt, endsAt, channel, location: location.trim() };
    setPreparing(true);
    setError("");
    try {
      const token = await getToken();
      const data = await previewFinalMeeting(code, proposed, token);
      // A reply without the count (an older server) doesn't say who the
      // confirmation goes to, so it can't stand for "nobody".
      if (!isCount(data?.recipientCount)) {
        throw new Error(
          "Unable to check who would get the confirmation email. Try again.",
        );
      }
      setFinalizeDialog({
        error: "",
        proposed,
        recipientCount: data.recipientCount,
        email: data.email ?? null,
        sample: data.sample ?? null,
      });
    } catch (requestError) {
      setError(requestError.message || "Unable to review this meeting time.");
    } finally {
      setPreparing(false);
    }
  };

  const confirmationRecipients = finalizeDialog?.recipientCount ?? 0;

  // Runs once the confirmation email was reviewed and confirmed; a failure
  // stays on the dialog's confirmation step, and trying again reuses the
  // same idempotency key. It finalizes the meeting that was reviewed.
  const confirm = async () => {
    const proposed = finalizeDialog?.proposed;
    if (!proposed) return;
    if (!confirmationKey.current) confirmationKey.current = crypto.randomUUID();
    setConfirming(true);
    setError("");
    setFinalizeDialog((dialog) => dialog && { ...dialog, error: "" });
    try {
      const token = await getToken();
      const data = await confirmFinalMeeting(
        code,
        {
          ...proposed,
          expectedVersion: event.version,
          idempotencyKey: confirmationKey.current,
        },
        token,
      );
      handOffFocus.current = isFinalized(data.event);
      setEvent(data.event);
      if (data.finalMeeting?.attendance) {
        recordAttendance(data.finalMeeting.attendance);
      }
      // Invitation delivery is tracked in the workspace banner with every
      // other email run, so it survives re-picks and refreshes.
      const delivery =
        data.deliveryRequest ||
        (data.deliveryRequestId
          ? {
              id: data.deliveryRequestId,
              operation: "final_confirmation",
              delivery: data.delivery,
            }
          : null);
      if (delivery) onDeliveryRequest?.(delivery);
      setStatus(
        confirmationRecipients > 0
          ? "The meeting is finalized and calendar invitations are queued."
          : "The meeting is finalized. Nobody was emailed.",
      );
      confirmationKey.current = "";
      setFinalizeDialog(null);
    } catch (requestError) {
      setFinalizeDialog(
        (dialog) =>
          dialog && {
            ...dialog,
            error: requestError.message || "Unable to finalize this meeting.",
          },
      );
    } finally {
      setConfirming(false);
    }
  };

  return {
    finalizeDialog,
    setFinalizeDialog,
    confirming,
    preparing,
    error,
    setError,
    status,
    handOffFocus,
    openFinalize,
    confirmationRecipients,
    confirm,
  };
}
