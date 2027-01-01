"use client";

import Alert from "@/components/feedback/Alert";
import AppHeader from "@/components/layout/AppHeader";
import LoadingState from "@/components/feedback/LoadingState";
import { useEmailSignIn } from "@/components/signin/useEmailSignIn";
import { PasswordForm } from "@/components/signin/PasswordForm";
import { VerificationForm } from "@/components/signin/VerificationForm";
import { EmailForm } from "@/components/signin/EmailForm";

export { destinationAfterAuthentication } from "@/components/signin/destination";

export default function ContinueWithEmailPage({
  next = "/dashboard",
  initialStatus = "",
}) {
  const {
    user,
    authLoading,
    mode,
    email,
    password,
    setPassword,
    code,
    sentEmail,
    infoMessage,
    error,
    fieldError,
    status,
    loading,
    clearFeedback,
    handleCodeRequest,
    resendCode,
    secondsRemaining,
    enterExistingCode,
    handleVerify,
    handlePasswordSubmit,
    switchMode,
    backToEmail,
    updateCode,
    updateEmail,
  } = useEmailSignIn({ initialStatus, next });

  if (authLoading || user) {
    return (
      <>
        <AppHeader />
        <main className="auth-page auth-page-with-header">
          <section className="auth-panel">
            <LoadingState
              label={
                authLoading ? "Checking your session…" : "Opening your account…"
              }
              className="p-0"
            />
          </section>
        </main>
      </>
    );
  }

  const alerts = (
    <>
      {error && <Alert variant="danger">{error}</Alert>}
      {status && <Alert variant="success">{status}</Alert>}
      {infoMessage && <Alert variant="info">{infoMessage}</Alert>}
    </>
  );
  const legalNotice = (
    <p className="small text-secondary mb-0">
      By continuing, you agree to receive a one-time verification email.
    </p>
  );
  const recoverHref =
    next !== "/dashboard"
      ? `/recover?next=${encodeURIComponent(next)}`
      : "/recover";

  // Separate form components remount the focused input whenever the step changes.
  let form;
  if (mode === "password")
    form = (
      <PasswordForm
        handlePasswordSubmit={handlePasswordSubmit}
        alerts={alerts}
        fieldError={fieldError}
        email={email}
        updateEmail={updateEmail}
        password={password}
        setPassword={setPassword}
        clearFeedback={clearFeedback}
        loading={loading}
        authLoading={authLoading}
        switchMode={switchMode}
        recoverHref={recoverHref}
        legalNotice={legalNotice}
      />
    );
  else if (sentEmail)
    form = (
      <VerificationForm
        handleVerify={handleVerify}
        alerts={alerts}
        sentEmail={sentEmail}
        code={code}
        updateCode={updateCode}
        loading={loading}
        authLoading={authLoading}
        resendCode={resendCode}
        secondsRemaining={secondsRemaining}
        backToEmail={backToEmail}
      />
    );
  else
    form = (
      <EmailForm
        handleCodeRequest={handleCodeRequest}
        secondsRemaining={secondsRemaining}
        enterExistingCode={enterExistingCode}
        alerts={alerts}
        fieldError={fieldError}
        email={email}
        updateEmail={updateEmail}
        loading={loading}
        authLoading={authLoading}
        switchMode={switchMode}
        legalNotice={legalNotice}
      />
    );
  return (
    <>
      <AppHeader />
      <main className="auth-page auth-page-with-header">{form}</main>
    </>
  );
}
