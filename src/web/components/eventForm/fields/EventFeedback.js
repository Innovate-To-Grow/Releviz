import Alert from "@/components/feedback/Alert";
import AppButton from "@/components/ui/AppButton";
import { RefreshIcon } from "@/components/ui/icons";

export function EventFeedback({ submission, error }) {
  const {
    conflictEvent,
    resetRequired,
    resetParticipantCount,
    resetConfirmed,
    setResetConfirmed,
    reloadLatestEvent,
  } = submission;
  const hasFeedback = Boolean(error || conflictEvent || resetRequired);
  return (
    <div
      className={`create-event-feedback d-flex flex-column gap-3${hasFeedback ? " mt-4" : ""}`}
    >
      {error && (
        <Alert variant="danger" className="create-event-error">
          {error}
        </Alert>
      )}

      {conflictEvent && (
        <Alert
          variant="warning"
          className="event-form-warning"
          actions={
            <AppButton
              variant="outlined"
              icon={<RefreshIcon />}
              onClick={reloadLatestEvent}
            >
              Reload latest event
            </AppButton>
          }
        >
          <p className="mb-0">
            The latest saved version is <strong>{conflictEvent.version}</strong>
            . Reload before deciding which edits to keep.
          </p>
        </Alert>
      )}

      {resetRequired && (
        <Alert
          variant="warning"
          role="alert"
          className="event-form-warning"
          title="Schedule changes require a response reset"
        >
          <p>
            Saving will clear draft and submitted availability for{" "}
            {resetParticipantCount}{" "}
            {resetParticipantCount === 1 ? "participant" : "participants"}.
            Invitations and participant membership will remain.
          </p>
          <div className="form-check">
            <input
              className="form-check-input"
              type="checkbox"
              id="reset-confirmed"
              checked={resetConfirmed}
              onChange={(event) => setResetConfirmed(event.target.checked)}
            />
            <label className="form-check-label" htmlFor="reset-confirmed">
              I understand that participant availability will be reset.
            </label>
          </div>
        </Alert>
      )}
    </div>
  );
}
