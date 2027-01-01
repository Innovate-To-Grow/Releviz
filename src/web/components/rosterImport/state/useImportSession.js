import { useRef, useState } from "react";
import { cancelRosterImport } from "@/lib/api/roster";

const EXPIRED_MESSAGE = "This import expired after 24 hours.";

function isGone(requestError) {
  return requestError?.status === 404 || requestError?.status === 410;
}

export function useImportSession({
  onEventChange,
  event,
  sheet,
  onClose,
  getToken,
  onSendInvitations,
}) {
  const { record } = sheet;

  const [phase, setPhase] = useState("source");
  const [mode, setMode] = useState("merge");
  const [confirmationCode, setConfirmationCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [expired, setExpired] = useState(false);
  const [result, setResult] = useState(null);
  const [confirmingDiscard, setConfirmingDiscard] = useState(false);
  const idempotencyKey = useRef("");

  // Reuse the key across retries until the source is reset.
  const resetCommitKey = () => {
    idempotencyKey.current = "";
  };
  const getCommitKey = () => {
    if (!idempotencyKey.current) idempotencyKey.current = crypto.randomUUID();
    return idempotencyKey.current;
  };

  const failWith = (requestError, fallback) => {
    if (requestError?.event) onEventChange?.(requestError.event);
    if (requestError?.status === 410) {
      setExpired(true);
      setError(EXPIRED_MESSAGE);
      return;
    }
    setError(requestError?.message || fallback);
  };

  // A preview that is already gone (expired, or cancelled elsewhere) needs
  // no cancelling; anything else is a real failure.
  const discardPreview = async (importId, token) => {
    try {
      await cancelRosterImport(event.code, importId, token);
    } catch (requestError) {
      if (!isGone(requestError)) throw requestError;
    }
  };

  // Closing with a live preview asks first; with nothing created yet, an
  // expired preview, or a finished import there is nothing to lose.
  const requestClose = () => {
    if (busy) return;
    if (record?.id && !result && !expired) {
      setConfirmingDiscard(true);
      return;
    }
    onClose?.();
  };

  const confirmDiscard = async () => {
    setBusy(true);
    setError("");
    try {
      const token = await getToken();
      await discardPreview(record.id, token);
      onClose?.();
    } catch (requestError) {
      setConfirmingDiscard(false);
      setError(requestError.message || "Unable to cancel this import.");
    } finally {
      setBusy(false);
    }
  };

  const receipt = result?.receipt || {};
  // A rebuild starts everyone over as Not invited, so all of them are up for
  // an invitation; a merge offers only the people it added.
  const invitableIds =
    (mode === "rebuild"
      ? result?.importedParticipantIds
      : result?.addedParticipantIds) || [];
  const reviewInvitations = () => {
    onClose?.();
    onSendInvitations?.(invitableIds);
  };

  return {
    phase,
    setPhase,
    mode,
    setMode,
    confirmationCode,
    setConfirmationCode,
    busy,
    setBusy,
    setError,
    expired,
    setExpired,
    setResult,
    resetCommitKey,
    getCommitKey,
    failWith,
    discardPreview,
    invitableIds,
    reviewInvitations,
    requestClose,
    error,
    result,
    receipt,
    confirmingDiscard,
    confirmDiscard,
    setConfirmingDiscard,
  };
}
