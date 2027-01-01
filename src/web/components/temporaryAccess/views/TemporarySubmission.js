import Alert from "@/components/feedback/Alert";
import AppButton from "@/components/ui/AppButton";
import { RefreshIcon, SendIcon } from "@/components/ui/icons";

export function TemporarySubmission({
  session,
  availability,
  draft,
  leavingPage,
}) {
  const {
    access: { event },
    serverWriteLock,
    conflictReloadPending,
    reloadLatestResponse,
  } = session;
  const {
    runAutosave,
    responseChangesDisabled,
    submitError,
    isSubmitting,
    submitSchedule,
  } = availability;
  const { draftSaveState, draftSaveError, saveConflict, submitted } = draft;
  return (
    <>
      {" "}
      {draftSaveState !== "idle" && (
        <Alert
          variant={
            draftSaveState === "failed"
              ? "danger"
              : draftSaveState === "submitted"
                ? "success"
                : "info"
          }
          role={draftSaveState === "failed" ? "alert" : "status"}
          actions={
            draftSaveState === "failed" ? (
              saveConflict ? (
                <AppButton
                  variant="outlined"
                  size="sm"
                  icon={<RefreshIcon />}
                  busy={conflictReloadPending}
                  disabled={conflictReloadPending}
                  onClick={() => void reloadLatestResponse()}
                >
                  {conflictReloadPending
                    ? "Reloading…"
                    : "Reload latest response"}
                </AppButton>
              ) : !responseChangesDisabled ? (
                <AppButton
                  variant="outlined"
                  size="sm"
                  onClick={() => void runAutosave()}
                >
                  Retry save
                </AppButton>
              ) : null
            ) : null
          }
        >
          <span>
            {draftSaveState === "saving" && "Saving draft…"}
            {draftSaveState === "saved" &&
              "Draft saved. Submit when you are ready."}
            {draftSaveState === "submitted" && "Schedule submitted."}
            {draftSaveState === "failed" &&
              (draftSaveError || "Draft autosave failed.")}
          </span>
        </Alert>
      )}
      {responseChangesDisabled && (
        <Alert variant="warning" role="status">
          {serverWriteLock
            ? serverWriteLock
            : event.status !== "active"
              ? `Responses are locked while this event is ${event.status}.`
              : "The response deadline has passed."}
        </Alert>
      )}
      {submitError && (
        <Alert variant="danger" role="alert">
          {submitError}
        </Alert>
      )}
      <div className="d-flex justify-content-end">
        <AppButton
          icon={<SendIcon />}
          busy={isSubmitting}
          disabled={
            isSubmitting ||
            responseChangesDisabled ||
            leavingPage ||
            Boolean(saveConflict)
          }
          onClick={() => void submitSchedule()}
        >
          {isSubmitting
            ? "Submitting…"
            : submitted
              ? "Update availability"
              : "Submit availability"}
        </AppButton>
      </div>
    </>
  );
}
