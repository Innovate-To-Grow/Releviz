import { useState } from "react";
import { fetchRosterSchedule } from "@/lib/api/roster";
import {
  ownedResponseMessage,
  participantFromSchedule,
  sameArrays,
} from "@/components/roster/schedule/scheduleResponse";

export function useScheduleEditor({
  access,
  getToken,
  event,
  listing,
  notices,
  dialogs,
}) {
  const { startingBrush, resetEdits } = access;
  const { loadRoster } = listing;
  const { toastFailure } = notices;
  const { setOpenPanel } = dialogs;

  const [editor, setEditor] = useState(null);
  const [editorInperson, setEditorInperson] = useState([]);
  const [editorVirtual, setEditorVirtual] = useState([]);

  const [editorValue, setEditorValue] = useState(startingBrush);
  const [editorSaving, setEditorSaving] = useState(false);
  const [editorError, setEditorError] = useState("");
  const [editorStatus, setEditorStatus] = useState("");
  const [editorSaved, setEditorSaved] = useState(false);
  const [editorConflict, setEditorConflict] = useState(null);
  const [discardConfirmOpen, setDiscardConfirmOpen] = useState(false);
  const [draftConfirmOpen, setDraftConfirmOpen] = useState(false);

  if (resetEdits) {
    setEditor(null);
    setEditorInperson([]);
    setEditorVirtual([]);
    setEditorValue(startingBrush);
    setEditorError("");
    setEditorStatus("");
    setEditorSaved(false);
    setEditorConflict(null);
    setDiscardConfirmOpen(false);
    setDraftConfirmOpen(false);
  }

  const openEditor = async (participant) => {
    try {
      const token = await getToken();
      const data = await fetchRosterSchedule(event.code, participant.id, token);
      // The organizer's own row is theirs to answer, never someone else's.
      if (
        data.participant?.canOrganizerEditAvailability === false &&
        !data.participant?.isOrganizer
      ) {
        // Claimed since the roster loaded.
        void loadRoster();
        toastFailure(ownedResponseMessage(participant.name));
        return;
      }
      const loaded = participantFromSchedule(data, event.slotCount || 0);
      setOpenPanel(null);
      setEditor(loaded);
      setEditorInperson(loaded.inpersonArray);
      setEditorVirtual(loaded.virtualArray);
      setEditorValue(startingBrush);
      setEditorError("");
      setEditorStatus("");
      setEditorSaved(false);
      setEditorConflict(null);
    } catch (requestError) {
      toastFailure(
        requestError.message ||
          `Unable to load ${participant.name}'s schedule.`,
      );
    }
  };

  const closeEditor = () => {
    // The drawer also fires onClose for Escape while a dialog of its own is
    // open; ignore those so one keypress closes only the dialog.
    if (discardConfirmOpen || draftConfirmOpen) return;
    const dirty =
      editor &&
      (!sameArrays(editorInperson, editor.inpersonArray) ||
        !sameArrays(editorVirtual, editor.virtualArray));
    if (dirty) {
      setDiscardConfirmOpen(true);
      return;
    }
    setEditor(null);
    setEditorConflict(null);
  };

  const discardEditorChanges = () => {
    setDiscardConfirmOpen(false);
    setEditor(null);
    setEditorConflict(null);
  };

  const reloadConflict = () => {
    if (!editorConflict) return;
    setEditor(editorConflict);
    setEditorInperson(editorConflict.inpersonArray);
    setEditorVirtual(editorConflict.virtualArray);
    setEditorConflict(null);
    setEditorError("");
    setEditorStatus("Latest response loaded.");
  };

  return {
    editor,
    setEditor,
    editorInperson,
    setEditorInperson,
    editorVirtual,
    setEditorVirtual,
    editorValue,
    setEditorValue,
    editorSaving,
    setEditorSaving,
    editorError,
    setEditorError,
    editorStatus,
    setEditorStatus,
    editorSaved,
    setEditorSaved,
    editorConflict,
    setEditorConflict,
    discardConfirmOpen,
    setDiscardConfirmOpen,
    draftConfirmOpen,
    setDraftConfirmOpen,
    openEditor,
    closeEditor,
    discardEditorChanges,
    reloadConflict,
  };
}
