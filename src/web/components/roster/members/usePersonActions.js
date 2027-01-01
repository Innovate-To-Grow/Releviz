import { useState } from "react";
import { panelConflictMessage } from "@/components/roster/members/useRowChanges";

export function usePersonActions({
  dialogs,
  notices,
  changes,
  invitations,
  listing,
}) {
  const { setOpenPanel, rowConflicts, openPanel } = dialogs;
  const { toastFailure, toastSuccess } = notices;
  const { patchRow, clearConflict } = changes;
  const { openSendDialog } = invitations;
  const { participants } = listing;

  const [personBusy, setPersonBusy] = useState(false);

  const openPerson = (participant) =>
    setOpenPanel({ type: "person", id: participant.id, participant });

  const reportRowResult = (result, onSaved) => {
    if (result.status === "saved") onSaved(result);
    else if (result.status === "failed") toastFailure(result.message);
  };

  const toggleIncluded = async (participant) => {
    const nextIncluded = !participant.included;
    const result = await patchRow(participant, { included: nextIncluded });
    reportRowResult(result, ({ name }) =>
      toastSuccess(
        nextIncluded
          ? `${name} now counts in the results.`
          : `${name} is left out of the results.`,
      ),
    );
  };

  // Re-runs the change a conflict stopped, against the version now shown.
  const applyAgain = async (participant) => {
    const conflict = rowConflicts[participant.id];
    if (!conflict) return;
    clearConflict(participant.id);
    const result = await patchRow(participant, conflict.updates);
    reportRowResult(result, ({ name }) => toastSuccess(`${name} was updated.`));
  };

  // The panel commits its draft only when the save landed: on a conflict it
  // keeps the typed values, stays unsaved, and its next Save runs against
  // the version the row now holds.
  const savePerson = async (participant, updates) => {
    setPersonBusy(true);
    try {
      const result = await patchRow(participant, updates, {
        markConflict: false,
      });
      if (result.status === "failed") throw new Error(result.message);
      if (result.status === "conflict")
        throw new Error(panelConflictMessage(result.name));
      if (result.status === "saved") {
        if (updates.email) {
          toastSuccess("Saved. The new address hasn't been invited yet.", {
            label: "Send invitation",
            onClick: () => openSendDialog({ participantIds: [participant.id] }),
          });
        } else toastSuccess("Saved.");
      }
    } finally {
      setPersonBusy(false);
    }
  };

  const panelPerson =
    openPanel?.type === "person"
      ? participants.find((candidate) => candidate.id === openPanel.id) ||
        openPanel.participant
      : null;
  const panelIndex = panelPerson
    ? participants.findIndex((candidate) => candidate.id === panelPerson.id)
    : -1;
  const panelPosition =
    panelIndex >= 0 ? { index: panelIndex, total: participants.length } : null;
  const movePerson = (step) => {
    const next = participants[panelIndex + step];
    if (next) openPerson(next);
  };

  return {
    personBusy,
    openPerson,
    reportRowResult,
    toggleIncluded,
    applyAgain,
    savePerson,
    panelPerson,
    panelPosition,
    movePerson,
  };
}
