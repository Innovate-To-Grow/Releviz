import { useState, useRef, useCallback } from "react";
import { fetchEvent } from "@/lib/api/events";
import { updateParticipant } from "@/lib/api/participants";
import { useDraftAutosave } from "@/components/autosave/useDraftAutosave";
import { useCurrentParticipant } from "@/components/response/useCurrentParticipant";

export function useMemberResponse({
  event,
  setEvent,
  user,
  getToken,
  respondIntent,
  consumeRespondIntent,
  responseChangesDisabled,
  bufferRef,
  draftSaveState,
}) {
  const [participantName, setParticipantName] = useState("");
  const [joined, setJoined] = useState(false);
  const [participantRefreshKey, setParticipantRefreshKey] = useState(0);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const participantIdRef = useRef(null);
  const participantLoadGenerationRef = useRef(0);
  const invalidateReads = useCallback(() => {
    // A GET that started before a local edit must never replace the draft.
    participantLoadGenerationRef.current += 1;
  }, []);
  const applyParticipantResponse = useCallback(
    (participant) => {
      invalidateReads();
      participantIdRef.current = participant.id;
      bufferRef.current.restore(
        participant,
        participant.availabilityInperson.map(Number),
        participant.availabilityVirtual.map(Number),
      );
      setParticipantName(participant.name);
      setJoined(true);
    },
    [bufferRef, invalidateReads],
  );
  const write = useCallback(
    async (changes) => {
      const id = participantIdRef.current;
      const token = await getToken();
      return updateParticipant(event.code, id, changes, token);
    },
    [event.code, getToken],
  );
  const { queueAutosave, runAutosave, flushPendingDraft } = useDraftAutosave({
    bufferRef,
    draftSaveState,
    responseChangesDisabled,
    write,
    memberIdRef: participantIdRef,
    onEdit: invalidateReads,
  });
  const { handleJoin, joinError } = useCurrentParticipant({
    event,
    user,
    participantRefreshKey,
    getToken,
    applyParticipantResponse,
    respondIntent,
    consumeRespondIntent,
    responseChangesDisabled,
    participantLoadGenerationRef,
    bufferRef,
  });
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState("");
  const handleSubmit = async () => {
    if (!participantIdRef.current) return;

    setIsSubmitting(true);
    setSubmitError("");

    try {
      const saved = await flushPendingDraft();
      if (!saved) {
        setSubmitError("Save the draft successfully before submitting.");
        return;
      }
      invalidateReads();
      const token = await getToken();
      const { participant } = await updateParticipant(
        event.code,
        participantIdRef.current,
        {
          submitted: 1,
          expectedVersion: bufferRef.current.version,
        },
        token,
      );
      applyParticipantResponse(participant);
    } catch (err) {
      setSubmitError(`Failed to submit: ${err.message}`);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleRefresh = async () => {
    if (isRefreshing) return;
    setIsRefreshing(true);
    try {
      const saved = await flushPendingDraft();
      if (!saved) return;
      // The organizer may have changed the event since this page loaded (for
      // example the starting schedule, which drives the brush and copy), so
      // reload it alongside the response; a failed event read is not fatal.
      try {
        const token = await getToken();
        const { event: latest } = await fetchEvent(event.code, token);
        setEvent(latest);
      } catch {
        // The response refresh below still runs against the current event.
      }
      setParticipantRefreshKey((key) => key + 1);
    } finally {
      setIsRefreshing(false);
    }
  };
  return {
    participantName,
    joined,
    handleJoin,
    joinError,
    applyParticipantResponse,
    queueAutosave,
    runAutosave,
    handleSubmit,
    submitError,
    isSubmitting,
    handleRefresh,
    isRefreshing,
  };
}
