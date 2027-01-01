import { useCallback, useEffect, useState } from "react";
import {
  fetchTempAccessSession,
  updateTempAccessParticipant,
} from "@/lib/api/tempAccess";
import { useDraftAutosave } from "@/components/autosave/useDraftAutosave";
import { useSchedulePainting } from "@/components/autosave/useSchedulePainting";
import { scheduleLength } from "@/components/temporaryAccess/session/schedules";

export function useTemporaryAvailability({
  session,
  eventCode,
  bufferRef,
  draft,
}) {
  const {
    access,
    serverWriteLock,
    onSaved,
    reconcileRejectedWrite,
    applyParticipant,
    applyAccessPayload,
  } = session;
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState("");
  const [responseDeadlinePassed, setResponseDeadlinePassed] = useState(false);
  useEffect(() => {
    const deadline = access?.event?.responseDeadline;
    if (!deadline) {
      const timer = window.setTimeout(
        () => setResponseDeadlinePassed(false),
        0,
      );
      return () => window.clearTimeout(timer);
    }
    let timer;
    const refreshDeadline = () => {
      const remaining = new Date(deadline).getTime() - new Date().getTime();
      if (!Number.isFinite(remaining) || remaining <= 0) {
        setResponseDeadlinePassed(true);
        return;
      }
      setResponseDeadlinePassed(false);
      timer = window.setTimeout(
        refreshDeadline,
        Math.min(remaining, 2_147_483_647),
      );
    };
    timer = window.setTimeout(refreshDeadline, 0);
    return () => window.clearTimeout(timer);
  }, [access?.event?.responseDeadline]);

  const responseChangesDisabled =
    !access?.event ||
    access.event.status !== "active" ||
    responseDeadlinePassed ||
    Boolean(serverWriteLock);
  const write = useCallback(
    (changes) => updateTempAccessParticipant(eventCode, changes),
    [eventCode],
  );
  const onFailure = useCallback(
    async (error) => {
      if (error.status === 409 && error.participant) {
        bufferRef.current.setConflict(error.participant);
        bufferRef.current.setError(
          "This schedule changed somewhere else. Reload the latest response before editing again.",
        );
      } else if (
        error.status === 401 ||
        error.status === 403 ||
        (error.status === 409 && !error.participant)
      ) {
        await reconcileRejectedWrite(error);
      } else {
        bufferRef.current.setError(error.message || "Draft autosave failed.");
      }
    },
    [bufferRef, reconcileRejectedWrite],
  );
  const { queueAutosave, runAutosave, flushPendingDraft } = useDraftAutosave({
    bufferRef,
    draftSaveState: draft.draftSaveState,
    responseChangesDisabled,
    write,
    onSaved,
    onFailure,
  });
  const painting = useSchedulePainting({
    event: access?.event,
    bufferRef,
    queueAutosave,
    responseChangesDisabled,
    numSlots: scheduleLength(access?.event, access?.participant),
  });
  const submitSchedule = async () => {
    setIsSubmitting(true);
    setSubmitError("");
    try {
      const saved = await flushPendingDraft();
      if (!saved) {
        setSubmitError("Resolve the draft save before submitting.");
        return;
      }
      const { participant } = await updateTempAccessParticipant(eventCode, {
        submitted: 1,
        expectedVersion: bufferRef.current.version,
      });
      applyParticipant(participant, access.event);
      bufferRef.current.setSubmitted(true);
      bufferRef.current.setState("submitted");
      try {
        applyAccessPayload(await fetchTempAccessSession(eventCode));
      } catch {
        // Submission succeeded even when re-reading the session fails.
      }
    } catch (error) {
      if (error.status === 409 && error.participant) {
        bufferRef.current.setConflict(error.participant);
        bufferRef.current.setState("failed");
        bufferRef.current.setError(
          "This schedule changed somewhere else. Reload the latest response before submitting.",
        );
      } else if (
        error.status === 401 ||
        error.status === 403 ||
        (error.status === 409 && !error.participant)
      ) {
        await reconcileRejectedWrite(error);
      }
      if (![401, 403].includes(error.status)) {
        setSubmitError(error.message || "Failed to submit availability.");
      }
    } finally {
      setIsSubmitting(false);
    }
  };
  return {
    isSubmitting,
    submitError,
    setSubmitError,
    submitSchedule,
    responseChangesDisabled,
    painting,
    runAutosave,
    flushPendingDraft,
  };
}
