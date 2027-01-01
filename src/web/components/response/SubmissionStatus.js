import Alert from "@/components/feedback/Alert";
import AppButton from "@/components/ui/AppButton";
import { SendIcon } from "@/components/ui/icons";

export function SubmissionStatus({
  event,
  responseChangesDisabled,
  draft,
  response,
}) {
  const { draftSaveState, draftSaveError, submitted, saveConflict } = draft;
  const {
    runAutosave,
    applyParticipantResponse,
    submitError,
    isSubmitting,
    handleSubmit,
  } = response;
  const saveStatusVariant =
    draftSaveState === "failed"
      ? "danger"
      : draftSaveState === "submitted"
        ? "success"
        : "info";
  return (
    <>
      {" "}
      {draftSaveState !== "idle" && (
        <Alert
          variant={saveStatusVariant}
          role={draftSaveState === "failed" ? "alert" : "status"}
          icon={draftSaveState !== "saving"}
          className={`participant-save-status${draftSaveState === "failed" ? " participant-save-status-failed" : ""}`}
          actions={
            draftSaveState === "failed" ? (
              saveConflict ? (
                <AppButton
                  variant="outlined"
                  size="sm"
                  onClick={() => applyParticipantResponse(saveConflict)}
                >
                  Reload latest response
                </AppButton>
              ) : (
                <AppButton
                  variant="outlined"
                  size="sm"
                  onClick={() => void runAutosave()}
                >
                  Retry save
                </AppButton>
              )
            ) : null
          }
        >
          <span className="save-status__text">
            {draftSaveState === "saving" && (
              <span
                className="spinner-border spinner-border-sm"
                aria-hidden="true"
              />
            )}
            <span>
              {draftSaveState === "saving" && "Saving draft…"}
              {draftSaveState === "saved" &&
                "Draft saved. Submit when you are ready."}
              {draftSaveState === "submitted" && "Schedule submitted."}
              {draftSaveState === "failed" &&
                (draftSaveError || "Draft autosave failed.")}
            </span>
          </span>
        </Alert>
      )}
      {submitError && (
        <Alert variant="danger" role="alert" className="participant-error">
          {submitError}
        </Alert>
      )}
      {responseChangesDisabled && (
        <Alert
          variant="warning"
          role="status"
          className="participant-locked-notice"
        >
          {event.status !== "active"
            ? `Responses are locked while this event is ${event.status}.`
            : "The response deadline has passed."}
        </Alert>
      )}
      <div className="d-flex flex-wrap gap-2">
        <AppButton
          onClick={handleSubmit}
          disabled={isSubmitting || responseChangesDisabled}
          busy={isSubmitting}
          icon={<SendIcon />}
        >
          {isSubmitting
            ? "Submitting..."
            : submitted
              ? "Update Availability"
              : "Submit Availability"}
        </AppButton>
      </div>
    </>
  );
}
