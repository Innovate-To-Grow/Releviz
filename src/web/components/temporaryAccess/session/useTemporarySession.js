import { useCallback, useState } from "react";
import { fetchTempAccessSession } from "@/lib/api/tempAccess";
import {
  restoreSchedule,
  unwrapAccessPayload,
} from "@/components/temporaryAccess/session/schedules";
import { forgetInvitation } from "@/components/temporaryAccess/session/invitation";

const SESSION_EXPIRED_MESSAGE =
  "This temporary session has expired. Open the link in your invitation email again to continue.";

export function useTemporarySession({
  eventCode,
  bufferRef,
  saveConflict,
  urlInvitation,
}) {
  const [phase, setPhase] = useState(urlInvitation ? "opening" : "loading");
  const [access, setAccess] = useState(null);
  const [conflictReloadPending, setConflictReloadPending] = useState(false);
  const [serverWriteLock, setServerWriteLock] = useState("");
  const [sessionEndMessage, setSessionEndMessage] = useState("");
  const applyParticipant = useCallback(
    (participant, event = access?.event) => {
      if (!participant || !event) return;
      restoreSchedule(bufferRef, event, participant);
      setConflictReloadPending(false);
      setAccess((current) => (current ? { ...current, participant } : current));
    },
    [access?.event, bufferRef],
  );

  const applyAccessPayload = useCallback(
    (payload) => {
      const next = unwrapAccessPayload(payload);
      if (!next.event || !next.participant) {
        throw new Error("Temporary access response is incomplete.");
      }
      restoreSchedule(bufferRef, next.event, next.participant);
      setConflictReloadPending(false);
      setServerWriteLock("");
      setSessionEndMessage("");
      setAccess(next);
      setPhase("access");
    },
    [bufferRef],
  );

  const endTemporaryAccess = useCallback(
    (message) => {
      bufferRef.current.clear();
      setAccess(null);
      setConflictReloadPending(false);
      setServerWriteLock("");
      setSessionEndMessage(message);
      setPhase("session-ended");
    },
    [bufferRef],
  );

  const reconcileRejectedWrite = useCallback(
    async (error) => {
      const accountUpgraded =
        error.status === 403 &&
        (error.errorCode === "temp_account_upgraded" ||
          (!error.errorCode && /full access/i.test(error.message || "")));
      if (error.status === 401 || accountUpgraded) {
        endTemporaryAccess(
          accountUpgraded
            ? "This account now has full access. Sign in with the full account to continue."
            : SESSION_EXPIRED_MESSAGE,
        );
        return;
      }

      // A lifecycle or exclusion denial is authoritative even if refreshing the
      // latest payload fails. Lock first so the page cannot keep queuing writes.
      setServerWriteLock(
        error.message || "This response can no longer be changed.",
      );

      try {
        const payload = await fetchTempAccessSession(eventCode);
        applyAccessPayload(payload);
        setServerWriteLock(
          error.message || "This response can no longer be changed.",
        );
        return;
      } catch (sessionError) {
        if (sessionError.status === 401 || sessionError.status === 403) {
          endTemporaryAccess(
            error.status === 403
              ? "This temporary access is no longer active. Sign in with the full account or open the link in your invitation email again."
              : SESSION_EXPIRED_MESSAGE,
          );
          return;
        }
      }

      bufferRef.current.setState("failed");
      bufferRef.current.setError(
        error.message || "This response can no longer be changed.",
      );
    },
    [applyAccessPayload, endTemporaryAccess, eventCode, bufferRef],
  );

  const reloadLatestResponse = async () => {
    if (!saveConflict || conflictReloadPending) return;
    const conflictParticipant = saveConflict;
    setConflictReloadPending(true);
    try {
      applyAccessPayload(await fetchTempAccessSession(eventCode));
    } catch (error) {
      if (error.status === 401 || error.status === 403) {
        endTemporaryAccess(
          "This temporary access is no longer active. Open the link in your invitation email again or sign in with the full account.",
        );
        return;
      }

      // The conflict payload is still the latest version returned by the
      // rejected write, so it is a safe fallback.
      applyParticipant(conflictParticipant, access?.event);
    } finally {
      setConflictReloadPending(false);
    }
  };
  const onSaved = useCallback((participant) => {
    setAccess((current) =>
      current
        ? {
            ...current,
            participant: { ...current.participant, ...participant },
          }
        : current,
    );
  }, []);
  function clearSession() {
    forgetInvitation(eventCode);
    setAccess(null);
    setPhase("logged-out");
  }
  return {
    phase,
    setPhase,
    access,
    applyAccessPayload,
    applyParticipant,
    reconcileRejectedWrite,
    reloadLatestResponse,
    conflictReloadPending,
    onSaved,
    clearSession,
    serverWriteLock,
    sessionEndMessage,
  };
}
