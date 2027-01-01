import BrandLogo from "@/components/layout/BrandLogo";
import LoadingState from "@/components/feedback/LoadingState";

import Alert from "@/components/feedback/Alert";
import AppButton from "@/components/ui/AppButton";

function CenteredStatus({
  title,
  message = "Please wait while we check this event link.",
  busy = false,
  failure = "",
  children = null,
}) {
  return (
    <main className="auth-page">
      <section className="auth-panel text-center" aria-busy={busy || undefined}>
        <BrandLogo
          alt="Releviz"
          className="brand-logo brand-logo--auth mx-auto"
          priority
        />
        <div>
          <span className="eyebrow">Temporary event access</span>
          <h1>{title}</h1>
          {busy ? (
            <LoadingState label={message} className="p-0" />
          ) : failure ? (
            <Alert variant="danger" className="text-start">
              {failure}
            </Alert>
          ) : (
            <p className="text-secondary mb-0">{message}</p>
          )}
        </div>
        {children}
      </section>
    </main>
  );
}

export function AccessStatus({
  phase,
  eventCode,
  sessionEndMessage,
  openError,
  retryOpening,
}) {
  if (!eventCode) {
    return (
      <CenteredStatus
        title="Access link required"
        message="Open the temporary access link in your invitation email."
      />
    );
  }

  if (phase === "loading" || phase === "opening") {
    return (
      <CenteredStatus
        title="Opening event access…"
        message={
          phase === "opening"
            ? "Opening your invitation…"
            : "Please wait while we check this event link."
        }
        busy
      />
    );
  }

  if (phase === "inactive") {
    return (
      <CenteredStatus
        title="This invitation link isn't active"
        message="It may have been replaced by a newer invitation, or the organizer changed the address it was sent to. Ask the organizer to send it again, or sign in if you have a Releviz account."
      />
    );
  }

  if (phase === "open-failed") {
    return (
      <CenteredStatus title="Invitation not opened" failure={openError}>
        <AppButton fullWidth autoFocus onClick={retryOpening}>
          Try again
        </AppButton>
      </CenteredStatus>
    );
  }

  if (
    phase === "unavailable" ||
    phase === "logged-out" ||
    phase === "session-ended"
  ) {
    return (
      <CenteredStatus
        title={
          phase === "logged-out"
            ? "You are signed out"
            : phase === "session-ended"
              ? "Temporary access ended"
              : "Access link required"
        }
        message={
          phase === "logged-out"
            ? "Open the link in your invitation email whenever you need to access this event again."
            : phase === "session-ended"
              ? sessionEndMessage
              : "Open the temporary access link in your invitation email. The link only works for its event."
        }
      />
    );
  }

  return null;
}
