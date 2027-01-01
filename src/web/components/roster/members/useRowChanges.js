import { useRef } from "react";
import { patchRosterParticipant } from "@/lib/api/roster";

function conflictMessage(name) {
  return `${name} was changed in another session, so your change wasn't saved. The latest values are shown.`;
}

// The person panel keeps its draft on a conflict, so there its Save is the
// "apply again".
export function panelConflictMessage(name) {
  return `${name} was changed in another session, so your change wasn't saved. Save again to apply it on top of the latest values.`;
}

function withoutKey(object, key) {
  if (!Object.hasOwn(object, key)) return object;
  const next = { ...object };
  delete next[key];
  return next;
}

export function useRowChanges({
  listing,
  dialogs,
  getToken,
  event,
  onResultsInvalidated,
}) {
  const { setParticipants, participantsRef, applyGroupStats, loadRoster } =
    listing;
  const { setOpenPanel, setRowConflicts } = dialogs;

  const rowMutationQueuesRef = useRef(new Map());

  const replaceRow = (participantId, patch) => {
    setParticipants((current) => {
      const next = current.map((candidate) =>
        candidate.id === participantId ? { ...candidate, ...patch } : candidate,
      );
      participantsRef.current = next;
      return next;
    });
    // A panel opened for someone the page does not list (from the create
    // reply, say) follows the change too, so its version stays current.
    setOpenPanel((current) =>
      current?.type === "person" && current.id === participantId
        ? {
            ...current,
            participant: {
              ...current.participant,
              ...patch,
              id: current.participant.id,
            },
          }
        : current,
    );
  };

  const clearConflict = (participantId) =>
    setRowConflicts((current) => withoutKey(current, participantId));

  // Every change to one row goes through here, one at a time per row and
  // always against the version this session holds. A newer version on the
  // server replaces the row with what it now holds and marks the conflict
  // on the row (Apply again / Dismiss) unless the caller keeps the change
  // itself, as the person panel does.
  const patchRow = async (
    participant,
    updates,
    { markConflict = true } = {},
  ) => {
    const previous =
      rowMutationQueuesRef.current.get(participant.id) || Promise.resolve();
    const request = previous
      .catch(() => {})
      .then(async () => {
        const latest =
          participantsRef.current.find(
            (candidate) => candidate.id === participant.id,
          ) || participant;
        try {
          const token = await getToken();
          const data = await patchRosterParticipant(
            event.code,
            participant.id,
            { ...updates, expectedVersion: latest.version },
            token,
          );
          const updated = data.participant || { ...latest, ...updates };
          replaceRow(participant.id, updated);
          clearConflict(participant.id);
          if (data.resultsRevision !== undefined)
            onResultsInvalidated?.(data.resultsRevision);
          // The server recounts the groups so their shared weights stay true
          // without reloading the whole page of people.
          if (Array.isArray(data.groups)) applyGroupStats(data.groups);
          return { status: "saved", data, name: latest.name };
        } catch (requestError) {
          if (requestError.status === 409 && requestError.participant) {
            replaceRow(participant.id, requestError.participant);
            if (markConflict) {
              setRowConflicts((current) => ({
                ...current,
                [participant.id]: {
                  message: conflictMessage(latest.name),
                  updates,
                },
              }));
            }
            return { status: "conflict", name: latest.name };
          }
          // Reload first: loadRoster clears the panel error when it starts.
          if (requestError.status === 409) await loadRoster();
          return {
            status: "failed",
            name: latest.name,
            message: requestError.message || `Unable to update ${latest.name}.`,
          };
        }
      });
    rowMutationQueuesRef.current.set(participant.id, request);
    const result = await request;
    if (rowMutationQueuesRef.current.get(participant.id) === request) {
      rowMutationQueuesRef.current.delete(participant.id);
    }
    return result;
  };

  return { clearConflict, patchRow };
}
