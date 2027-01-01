import Link from "next/link";
import Alert from "@/components/feedback/Alert";
import AppButton from "@/components/ui/AppButton";
import FormField from "@/components/ui/FormField";
import LoadingState from "@/components/feedback/LoadingState";
import { ArrowRightIcon, SendIcon } from "@/components/ui/icons";
import { useTemporarySignup } from "@/components/signup/useTemporarySignup";

export function TemporaryUpgradeSignupContent({ searchParams, next }) {
  const {
    upgradeMode,
    authLoading,
    step,
    form,
    error,
    loading,
    upgradeSessionState,
    upgradeSessionError,
    registrationEmail,
    upgradeReady,
    setField,
    submitDetails,
    submitCode,
  } = useTemporarySignup({ searchParams, next });

  return (
    <main className="auth-page auth-page-with-header">
      <form
        className="auth-panel"
        onSubmit={step === "details" ? submitDetails : submitCode}
      >
        <div>
          <h1>Upgrade your account</h1>
          <p>
            {step === "details"
              ? "Set up your Releviz account."
              : "Enter the email verification code."}
          </p>
        </div>
        {upgradeMode && upgradeSessionState === "loading" && (
          <LoadingState
            label="Checking your temporary event access…"
            className="p-0"
          />
        )}
        {upgradeSessionError && (
          <Alert variant="danger">{upgradeSessionError}</Alert>
        )}
        {error && <Alert variant="danger">{error}</Alert>}
        {step === "details" ? (
          <>
            <div className="form-row-2">
              <FormField label="First name">
                <input
                  className="form-control"
                  value={form.firstName}
                  onChange={(event) =>
                    setField("firstName", event.target.value)
                  }
                  autoComplete="given-name"
                  required
                />
              </FormField>
              <FormField label="Last name">
                <input
                  className="form-control"
                  value={form.lastName}
                  onChange={(event) => setField("lastName", event.target.value)}
                  autoComplete="family-name"
                  required
                />
              </FormField>
            </div>
            <FormField
              label="Email"
              help={
                upgradeMode
                  ? upgradeSessionState === "ready"
                    ? "This email is fixed so your existing event responses stay connected."
                    : "Your email is loaded from this event's verified temporary session."
                  : null
              }
            >
              <input
                className={`form-control${upgradeMode ? " bg-body-tertiary" : ""}`}
                value={registrationEmail}
                onChange={(event) => setField("email", event.target.value)}
                type="email"
                autoComplete="email"
                readOnly={upgradeMode}
                required
              />
            </FormField>
            <FormField label="Password">
              <input
                className="form-control"
                value={form.password}
                onChange={(event) => setField("password", event.target.value)}
                type="password"
                autoComplete="new-password"
                minLength={8}
                required
              />
            </FormField>
            <FormField label="Confirm password">
              <input
                className="form-control"
                value={form.passwordConfirm}
                onChange={(event) =>
                  setField("passwordConfirm", event.target.value)
                }
                type="password"
                autoComplete="new-password"
                minLength={8}
                required
              />
            </FormField>
          </>
        ) : (
          <FormField label="Verification code">
            <input
              className="form-control"
              value={form.code}
              onChange={(event) => setField("code", event.target.value)}
              inputMode="numeric"
              autoComplete="one-time-code"
              required
            />
          </FormField>
        )}
        <AppButton
          type="submit"
          fullWidth
          icon={step === "details" ? <SendIcon /> : <ArrowRightIcon />}
          busy={loading}
          disabled={loading || authLoading || !upgradeReady}
        >
          {upgradeSessionState === "loading"
            ? "Checking temporary access…"
            : loading
              ? "Working..."
              : step === "details"
                ? "Send verification code"
                : "Verify and continue"}
        </AppButton>
        <p className="text-secondary text-center mb-0">
          Prefer email verification?{" "}
          <Link href={`/login?next=${encodeURIComponent(next)}`}>
            Continue with email
          </Link>
        </p>
      </form>
    </main>
  );
}
