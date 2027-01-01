import { useState, useEffect, useRef } from "react";
import { fetchCurrentParticipant, joinEvent } from "@/lib/api/participants";

export function useCurrentParticipant({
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
}) {
  const [joinError, setJoinError] = useState("");
  const respondJoinAttemptedRef = useRef(false);
  useEffect(() => {
    respondJoinAttemptedRef.current = false;
  }, [event?.code]);

  useEffect(() => {
    if (!event?.code || !user?.id) return;
    let active = true;

    async function joinFromIntent(token) {
      if (!respondIntent || respondJoinAttemptedRef.current) return;
      respondJoinAttemptedRef.current = true;

      if (responseChangesDisabled) {
        setJoinError("This event is no longer accepting responses.");
        consumeRespondIntent();
        return;
      }

      try {
        const { participant } = await joinEvent(event.code, token);
        if (!active) return;
        applyParticipantResponse(participant);
      } catch (err) {
        if (!active) return;
        setJoinError(
          `We couldn't start your response: ${err.message || "Please try again."}`,
        );
      } finally {
        if (active) consumeRespondIntent();
      }
    }

    async function loadCurrentParticipant() {
      const requestGeneration = ++participantLoadGenerationRef.current;
      let token;
      try {
        token = await getToken();
        const data = await fetchCurrentParticipant(event.code, token);
        if (
          !active ||
          requestGeneration !== participantLoadGenerationRef.current
        )
          return;
        if (data.participant) {
          const localVersion = Number(bufferRef.current.version);
          const fetchedVersion = Number(data.participant.version);
          const responseIsOlder =
            Number.isFinite(localVersion) &&
            Number.isFinite(fetchedVersion) &&
            fetchedVersion < localVersion;
          if (
            bufferRef.current.dirty ||
            bufferRef.current.inFlight ||
            responseIsOlder
          ) {
            return;
          }
          applyParticipantResponse(data.participant);
          if (respondIntent) consumeRespondIntent();
          return;
        }
      } catch {
        // A person who has not joined yet has no current participant response.
      }
      if (
        !active ||
        requestGeneration !== participantLoadGenerationRef.current ||
        !respondIntent
      )
        return;
      if (!token) {
        try {
          token = await getToken();
        } catch (err) {
          if (!active) return;
          setJoinError(
            `We couldn't start your response: ${err.message || "Please try again."}`,
          );
          consumeRespondIntent();
          return;
        }
      }
      await joinFromIntent(token);
    }

    const timer = setTimeout(loadCurrentParticipant, 0);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [
    event?.code,
    user?.id,
    participantRefreshKey,
    bufferRef,
    participantLoadGenerationRef,
    getToken,
    applyParticipantResponse,
    respondIntent,
    consumeRespondIntent,
    responseChangesDisabled,
  ]);

  const handleJoin = async () => {
    setJoinError("");

    try {
      const token = await getToken();
      const { participant } = await joinEvent(event.code, token);
      applyParticipantResponse(participant);
    } catch (err) {
      setJoinError(`Failed to join: ${err.message}`);
    }
  };
  return { handleJoin, joinError };
}
