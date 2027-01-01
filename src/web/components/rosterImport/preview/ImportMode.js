import Alert from "@/components/feedback/Alert";
import FormField from "@/components/ui/FormField";

export function ImportMode({ sheet, session, event }) {
  const { mergeModeId, rebuildModeId } = sheet;
  const { mode, setMode, confirmationCode, setConfirmationCode } = session;

  return (
    <fieldset className="import-sheet__apply">
      <legend className="fs-6 fw-semibold mb-2">
        Apply to the participant list
      </legend>
      <div className="form-check">
        <input
          id={mergeModeId}
          className="form-check-input"
          type="radio"
          name="import-mode"
          value="merge"
          checked={mode === "merge"}
          onChange={() => setMode("merge")}
        />
        <label className="form-check-label" htmlFor={mergeModeId}>
          Add and update people. Schedules, invitations and history are kept.
        </label>
      </div>
      <div className="form-check">
        <input
          id={rebuildModeId}
          className="form-check-input"
          type="radio"
          name="import-mode"
          value="rebuild"
          checked={mode === "rebuild"}
          onChange={() => setMode("rebuild")}
        />
        <label className="form-check-label" htmlFor={rebuildModeId}>
          Replace the whole list. Deletes every schedule, invitation and pending
          email.
        </label>
      </div>
      {mode === "rebuild" && (
        <div className="import-sheet__rebuild d-flex flex-column gap-3 mt-3">
          <Alert variant="warning" role="note">
            Rebuilding clears schedules, invitations, and pending delivery.
            Everyone starts as Not invited and gets no reminders until you send
            invitations, which you can review once the import is done.
          </Alert>
          <FormField
            label={`Type ${event.code} to confirm`}
            className="import-sheet__confirmation-field"
          >
            <input
              className="form-control"
              aria-label="Rebuild confirmation code"
              value={confirmationCode}
              onChange={(changeEvent) =>
                setConfirmationCode(changeEvent.target.value)
              }
              autoComplete="off"
            />
          </FormField>
        </div>
      )}
    </fieldset>
  );
}
