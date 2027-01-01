import { updateParticipant } from "@/lib/api/participants";
import {
  OWNED_RESPONSE_CODES,
  ownedResponseMessage,
} from "@/components/roster/schedule/scheduleResponse";

export function saveScheduleActions({
  schedule,
  getToken,
  event,
  onResultsInvalidated,
  listing,
  notices,
  access,
  changes,
  person,
}) {
  const {
    editor,
    setEditorSaving,
    setEditorError,
    setEditorStatus,
    editorInperson,
    editorVirtual,
    setEditor,
    setEditorInperson,
    setEditorVirtual,
    setEditorSaved,
    setEditorConflict,
    setDiscardConfirmOpen,
    setDraftConfirmOpen,
  } = schedule;
  const { loadRoster, participants } = listing;
  const { toastFailure, toastSuccess } = notices;
  const { active, deadlinePassed } = access;
  const { patchRow } = changes;
  const { reportRowResult } = person;

  const saveEditor = async (submit) => {
    if (!editor) return;
    setEditorSaving(true);
    setEditorError("");
    setEditorStatus("");
    try {
      const token = await getToken();
      const data = await updateParticipant(
        event.code,
        editor.id,
        {
          // The organizer's own name comes from their account.
          ...(editor.isOrganizer ? {} : { name: editor.name }),
          availabilityInperson: editorInperson,
          availabilityVirtual: editorVirtual,
          submitted: submit ? 1 : 0,
          expectedVersion: editor.version,
        },
        token,
      );
      const updated = {
        ...editor,
        ...data.participant,
        inpersonArray: (
          data.participant.availabilityInperson || editorInperson
        ).map(Number),
        virtualArray: (
          data.participant.availabilityVirtual || editorVirtual
        ).map(Number),
      };
      setEditor(updated);
      setEditorInperson(updated.inpersonArray);
      setEditorVirtual(updated.virtualArray);
      setEditorStatus(submit ? "Schedule submitted." : "Draft saved.");
      setEditorSaved(true);
      onResultsInvalidated?.();
      loadRoster();
    } catch (requestError) {
      if (requestError.status === 409 && requestError.participant) {
        const conflict = {
          ...requestError.participant,
          id: requestError.participant.id || editor.id,
          inpersonArray: (
            requestError.participant.availabilityInperson ||
            editor.inpersonArray
          ).map(Number),
          virtualArray: (
            requestError.participant.availabilityVirtual || editor.virtualArray
          ).map(Number),
        };
        setEditorConflict(conflict);
        setEditorError(
          "This response changed after you opened it. Reload the latest response.",
        );
      } else if (
        requestError.status === 403 &&
        OWNED_RESPONSE_CODES.has(requestError.errorCode || requestError.code)
      ) {
        const name = editor.name;
        setEditor(null);
        setDiscardConfirmOpen(false);
        void loadRoster();
        toastFailure(ownedResponseMessage(name));
      } else {
        setEditorError(requestError.message || "Unable to save this schedule.");
      }
    } finally {
      setEditorSaving(false);
    }
  };

  // Saving a submitted response as a draft takes it out of the results, so
  // that is confirmed first.
  const requestSaveDraft = () => {
    if (editor?.submitted) setDraftConfirmOpen(true);
    else void saveEditor(false);
  };

  const editorRow = editor
    ? participants.find((candidate) => candidate.id === editor.rosterId)
    : null;
  const editorLeftOut = Boolean(
    editor &&
    (editorRow ? editorRow.included === false : editor.included === false),
  );
  const editorOwn = Boolean(editor?.isOrganizer);
  const editorResponsesOpen = active && !(deadlinePassed && editorOwn);

  const countEditorIn = async () => {
    if (!editor) return;
    const row = editorRow || {
      id: editor.rosterId,
      name: editor.name,
      version: editor.rowVersion,
    };
    const result = await patchRow(row, { included: true });
    reportRowResult(result, ({ name }) => {
      setEditor((current) =>
        current ? { ...current, included: true } : current,
      );
      toastSuccess(`${name} now counts in the results.`);
    });
  };

  return {
    saveEditor,
    requestSaveDraft,
    editorLeftOut,
    editorOwn,
    editorResponsesOpen,
    countEditorIn,
  };
}
