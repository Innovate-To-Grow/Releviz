import { useCallback } from "react";
import { useDraftNavigation } from "./useDraftNavigation";
export function useDraftAutosave({
  bufferRef,
  draftSaveState,
  responseChangesDisabled,
  write,
  memberIdRef,
  onSaved,
  onFailure,
  onEdit,
}) {
  const runAutosave = useCallback(async () => {
    if (bufferRef.current.inFlight) {
      bufferRef.current.pending = true;
      return bufferRef.current.inFlight;
    }
    if (!bufferRef.current.dirty) return true;
    if (responseChangesDisabled) {
      bufferRef.current.setState("failed");
      bufferRef.current.setError(
        "Responses are locked, so this draft could not be saved.",
      );
      return false;
    }
    if (memberIdRef && !memberIdRef.current) return false;
    if (bufferRef.current.version === null) return false;

    const inperson = [...bufferRef.current.inperson];
    const virtual = [...bufferRef.current.virtual];
    const fingerprint = JSON.stringify([inperson, virtual]);
    const expectedVersion = bufferRef.current.version;
    bufferRef.current.pending = false;
    bufferRef.current.setState("saving");
    bufferRef.current.setError("");
    if (!memberIdRef) bufferRef.current.setConflict(null);

    const request = (async () => {
      try {
        const { participant } = await write({
          availabilityInperson: inperson,
          availabilityVirtual: virtual,
          submitted: 0,
          expectedVersion,
        });
        bufferRef.current.version = participant.version;
        bufferRef.current.setSubmitted(false);
        if (onSaved) onSaved(participant);
        else bufferRef.current.setConflict(null);
        // A later stroke needs another save even though this request succeeded.
        const currentFingerprint = JSON.stringify([
          bufferRef.current.inperson,
          bufferRef.current.virtual,
        ]);
        bufferRef.current.dirty = currentFingerprint !== fingerprint;
        bufferRef.current.pending = bufferRef.current.dirty;
        bufferRef.current.setState(
          bufferRef.current.dirty ? "saving" : "saved",
        );
        return true;
      } catch (error) {
        bufferRef.current.dirty = true;
        bufferRef.current.setState("failed");
        if (onFailure) await onFailure(error);
        else {
          bufferRef.current.setError(error.message || "Draft autosave failed.");
          bufferRef.current.setConflict(error.participant || null);
        }
        return false;
      }
    })();

    bufferRef.current.inFlight = request;
    const saved = await request;
    bufferRef.current.inFlight = null;
    if (saved && bufferRef.current.pending && bufferRef.current.dirty) {
      bufferRef.current.timer = window.setTimeout(() => {
        void bufferRef.current.runner?.();
      }, 0);
    }
    return saved;
  }, [
    bufferRef,
    memberIdRef,
    onSaved,
    onFailure,
    responseChangesDisabled,
    write,
  ]);

  const queueAutosave = useCallback(() => {
    onEdit?.();
    bufferRef.current.dirty = true;
    bufferRef.current.pending = true;
    bufferRef.current.setSubmitted(false);
    bufferRef.current.setState("saving");
    bufferRef.current.setError("");
    bufferRef.current.setConflict(null);
    if (bufferRef.current.timer) window.clearTimeout(bufferRef.current.timer);
    bufferRef.current.timer = window.setTimeout(() => {
      void bufferRef.current.runner?.();
    }, 700);
  }, [bufferRef, onEdit]);
  const flushPendingDraft = useDraftNavigation(
    bufferRef,
    draftSaveState,
    runAutosave,
  );
  return { runAutosave, queueAutosave, flushPendingDraft };
}
