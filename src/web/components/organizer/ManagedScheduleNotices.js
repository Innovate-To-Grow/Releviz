import Alert from "@/components/feedback/Alert";
import AppButton from "@/components/ui/AppButton";

export function ManagedScheduleAccess({
  ownResponse,
  participant,
  fullAccount,
  leftOut,
  onCountIn,
  saving,
  responsesOpen,
  countInAllowed,
}) {
  return (
    <>
      {ownResponse ? (
        <p className="text-secondary mb-0">
          You answer as {participant.name}, the name on your account. Your
          answers count in the results like everyone else&apos;s.
        </p>
      ) : (
        <p className="text-secondary mb-0">
          {fullAccount
            ? "You can enter this schedule until they join, save, or submit it themselves; after that only they can change it."
            : "You and this participant edit the same response."}
        </p>
      )}

      {leftOut && (
        <Alert
          variant="warning"
          role="status"
          className="managed-drawer__left-out"
          actions={
            <AppButton
              variant="outlined"
              onClick={onCountIn}
              disabled={saving || !responsesOpen || !countInAllowed}
            >
              Count them again
            </AppButton>
          }
        >
          {participant.name} is left out of the results, so their answers
          don&apos;t count.
        </Alert>
      )}
    </>
  );
}

export function ManagedScheduleFeedback({
  responsesOpen,
  lockReason,
  error,
  conflictParticipant,
  onReloadLatest,
  status,
}) {
  return (
    <>
      {!responsesOpen && (
        <Alert variant="warning" role="note">
          {lockReason}
        </Alert>
      )}
      {error && (
        <Alert
          variant="danger"
          role="alert"
          className="managed-drawer__error"
          actions={
            conflictParticipant ? (
              <AppButton variant="outlined" onClick={onReloadLatest}>
                Reload latest response
              </AppButton>
            ) : null
          }
        >
          <p className="mb-0">{error}</p>
        </Alert>
      )}
      {status && (
        <Alert
          variant="success"
          role="status"
          className="managed-drawer__status"
        >
          {status}
        </Alert>
      )}
    </>
  );
}
