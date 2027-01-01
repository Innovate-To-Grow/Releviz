import { useState, useCallback, useRef } from "react";
import { selectionFromRecommendation } from "@/lib/meetingWindows";

export function useWorkspaceActions({
  event,
  setEvent,
  getToken,
  rosterRef,
  paceRef,
}) {
  const overviewRef = useRef(null);
  const [selection, setSelection] = useState(null);
  const [resultsInvalidationKey, setResultsInvalidationKey] = useState(0);
  const [workspaceError, setWorkspaceError] = useState("");

  const handleChoose = useCallback(
    (recommendation) => {
      setSelection(
        selectionFromRecommendation(recommendation, event, {
          now: Date.now(),
        }),
      );
    },
    [event],
  );

  // Sends the organizer to the Overview and opens its inline editor on the
  // deadline, for the notices elsewhere on the page that point at it.
  const handleEditDeadline = useCallback(() => {
    document.getElementById("organizer-overview")?.scrollIntoView({
      behavior: "auto",
      block: "start",
    });
    overviewRef.current?.edit({ field: "deadline" });
  }, []);

  const invalidateResults = useCallback(() => {
    setSelection(null);
    setResultsInvalidationKey((current) => current + 1);
    // The organizer is editing: keep new responses coming in quickly.
    paceRef.current?.hurry();
  }, [paceRef]);

  const handleEventSaved = useCallback(
    async (result) => {
      if (result?.event) setEvent(result.event);
      invalidateResults();

      if (result?.responsesReset) {
        try {
          const token = await getToken();
          await rosterRef.current?.refresh(token);
        } catch (requestError) {
          setWorkspaceError(
            requestError.message ||
              "The event was saved, but the participant list could not be refreshed.",
          );
        }
      }
    },
    [getToken, invalidateResults, setEvent, rosterRef],
  );

  return {
    overviewRef,
    selection,
    setSelection,
    resultsInvalidationKey,
    workspaceError,
    handleChoose,
    handleEditDeadline,
    invalidateResults,
    handleEventSaved,
  };
}
