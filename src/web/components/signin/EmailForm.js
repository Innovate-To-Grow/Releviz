import AppButton from "@/components/ui/AppButton";
import FormField from "@/components/ui/FormField";
import { EmailIcon } from "@/components/ui/icons";
import { EMAIL_PATTERN } from "@/lib/account/email";
import { PanelHeader } from "@/components/signin/PanelHeader";

export function EmailForm({
  handleCodeRequest,
  alerts,
  fieldError,
  email,
  updateEmail,
  enterExistingCode,
  secondsRemaining,
  loading,
  authLoading,
  switchMode,
  legalNotice,
}) {
  return (
    <form
      key="code"
      className="auth-panel"
      onSubmit={handleCodeRequest}
      noValidate
    >
      <PanelHeader
        title="Welcome to Releviz"
        subtitle="Enter your email to sign in or create your account"
      />
      {alerts}
      <FormField
        id="login-identifier"
        label="Email"
        help="We'll email you a 6-digit sign-in code. New here? This creates your account."
        error={fieldError.email}
      >
        <input
          className="form-control"
          value={email}
          onChange={updateEmail}
          disabled={loading}
          type="email"
          autoComplete="username"
          placeholder="you@email.com"
          autoFocus
          required
        />
      </FormField>
      <AppButton
        type="submit"
        fullWidth
        icon={<EmailIcon />}
        busy={loading}
        disabled={
          loading ||
          authLoading ||
          secondsRemaining > 0 ||
          !EMAIL_PATTERN.test(email.trim())
        }
      >
        {loading
          ? "Sending code..."
          : secondsRemaining > 0
            ? `Request code in ${secondsRemaining}s`
            : "Continue"}
      </AppButton>
      {secondsRemaining > 0 && EMAIL_PATTERN.test(email.trim()) && (
        <button
          type="button"
          className="btn btn-link p-0 align-self-center"
          onClick={enterExistingCode}
          disabled={loading}
        >
          Enter a code you already have
        </button>
      )}
      <button
        type="button"
        className="btn btn-link p-0 align-self-center"
        onClick={() => switchMode("password")}
        disabled={loading}
      >
        Sign in with password instead
      </button>
      {legalNotice}
    </form>
  );
}
