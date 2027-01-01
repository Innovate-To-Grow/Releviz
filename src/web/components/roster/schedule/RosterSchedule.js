import ConfirmDialog from "@/components/ui/ConfirmDialog";
import { ManagedScheduleDrawer } from "@/components/organizer/OrganizerPanels";

export function RosterSchedule({ event, schedule, scheduleActions, access }) {
  const {
    editor,
    editorInperson,
    editorVirtual,
    editorValue,
    setEditorValue,
    editorSaved,
    editorSaving,
    editorError,
    editorStatus,
    editorConflict,
    setEditorInperson,
    setEditorVirtual,
    reloadConflict,
    closeEditor,
    draftConfirmOpen,
    setDraftConfirmOpen,
    discardConfirmOpen,
    discardEditorChanges,
    setDiscardConfirmOpen,
  } = schedule;
  const {
    editorResponsesOpen,
    editorOwn,
    editorLeftOut,
    countEditorIn,
    requestSaveDraft,
    saveEditor,
  } = scheduleActions;
  const { active, deadlinePassed, mutable } = access;

  return (
    <>
      {" "}
      <ManagedScheduleDrawer
        event={event}
        mode={event.mode || "inperson"}
        participant={editor}
        inperson={editorInperson}
        virtual={editorVirtual}
        availabilityValue={editorValue}
        onAvailabilityValueChange={setEditorValue}
        responsesOpen={editorResponsesOpen}
        lockReason={
          active && editorOwn && deadlinePassed
            ? "The response deadline has passed, so your own answers can't change."
            : undefined
        }
        leftOut={editorLeftOut}
        countInAllowed={mutable}
        saved={editorSaved}
        saving={editorSaving}
        error={editorError}
        status={editorStatus}
        conflictParticipant={editorConflict}
        onInpersonPaint={(index) =>
          setEditorInperson((current) =>
            current.map((value, currentIndex) =>
              currentIndex === index ? editorValue : value,
            ),
          )
        }
        onVirtualPaint={(index) =>
          setEditorVirtual((current) =>
            current.map((value, currentIndex) =>
              currentIndex === index ? editorValue : value,
            ),
          )
        }
        onCopy={(source, target) => {
          const next = [
            ...(source === "inperson" ? editorInperson : editorVirtual),
          ];
          if (target === "inperson") setEditorInperson(next);
          else setEditorVirtual(next);
        }}
        onCountIn={() => void countEditorIn()}
        onSaveDraft={requestSaveDraft}
        onSubmit={() => void saveEditor(true)}
        onReloadLatest={reloadConflict}
        onClose={closeEditor}
      />
      {draftConfirmOpen && editor && (
        <ConfirmDialog
          title="Save as a draft?"
          confirmLabel="Save as draft"
          onConfirm={() => {
            setDraftConfirmOpen(false);
            void saveEditor(false);
          }}
          onClose={() => setDraftConfirmOpen(false)}
        >
          <p className="mb-0">
            This takes {editor.name}&apos;s answers out of the results until you
            submit again.
          </p>
        </ConfirmDialog>
      )}
      {discardConfirmOpen && (
        <ConfirmDialog
          title="Discard unsaved changes?"
          confirmLabel="Discard changes"
          onConfirm={discardEditorChanges}
          onClose={() => setDiscardConfirmOpen(false)}
        >
          <p className="mb-0">
            You have unsaved changes to this participant&apos;s schedule.
            Discard them?
          </p>
        </ConfirmDialog>
      )}
    </>
  );
}
