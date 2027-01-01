import { useCallback, useEffect } from "react";
import useAutosaveNavigationGuard from "@/components/availability/useAutosaveNavigationGuard";
export function useDraftNavigation(bufferRef, draftSaveState, runAutosave) {
  useEffect(() => {
    bufferRef.current.runner = runAutosave;
  }, [bufferRef, runAutosave]);

  useEffect(() => {
    bufferRef.current.saveState = draftSaveState;
  }, [bufferRef, draftSaveState]);
  const flushPendingDraft = useCallback(async () => {
    if (bufferRef.current.timer) {
      window.clearTimeout(bufferRef.current.timer);
      bufferRef.current.timer = null;
    }
    while (bufferRef.current.dirty || bufferRef.current.inFlight) {
      const saved = await bufferRef.current.runner?.();
      if (!saved) return false;
    }
    return true;
  }, [bufferRef]);

  const hasPendingDraft = useCallback(
    () =>
      bufferRef.current.dirty ||
      Boolean(bufferRef.current.inFlight) ||
      bufferRef.current.saveState === "saving" ||
      bufferRef.current.saveState === "failed",
    [bufferRef],
  );

  useAutosaveNavigationGuard({
    hasPending: hasPendingDraft,
    flush: flushPendingDraft,
    pending: draftSaveState === "saving" || draftSaveState === "failed",
  });

  useEffect(() => {
    const activeDraft = bufferRef.current;
    const warnBeforeUnload = (event) => {
      if (
        !activeDraft.dirty &&
        activeDraft.saveState !== "saving" &&
        activeDraft.saveState !== "failed"
      ) {
        return;
      }
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", warnBeforeUnload);
    return () => {
      window.removeEventListener("beforeunload", warnBeforeUnload);
      if (activeDraft.timer) {
        window.clearTimeout(activeDraft.timer);
        activeDraft.timer = null;
      }
    };
  }, [bufferRef]);
  return flushPendingDraft;
}
