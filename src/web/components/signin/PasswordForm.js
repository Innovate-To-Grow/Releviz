import Link from "next/link";
import AppButton from "@/components/ui/AppButton";
import FormField from "@/components/ui/FormField";
import { ArrowRightIcon } from "@/components/ui/icons";
import { PanelHeader } from "@/components/signin/PanelHeader";

export function PasswordForm({
  handlePasswordSubmit,
  alerts,
  fieldError,
  email,
  updateEmail,
  password,
  setPassword,
  clearFeedback,
  loading,
  authLoading,
  switchMode,
  recoverHref,
  legalNotice,
}) {
  return (
    <form
      key="password"
      className="auth-panel"
      onSubmit={handlePasswordSubmit}
      noValidate
    >
      <PanelHeader
        title="Welcome to Releviz"
        subtitle="Enter your email to sign in or create your account"
      />
      {alerts}
      <FormField id="login-email" label="Email" error={fieldError.email}>
        <input
          className="form-control"
          value={email}
          onChange={updateEmail}
          type="email"
          autoComplete="username"
          placeholder="you@email.com"
          autoFocus={!email}
          required
        />
      </FormField>
      <FormField
        id="login-password"
        label="Password"
        error={fieldError.password}
      >
        <input
          className="form-control"
          value={password}
          onChange={(event) => {
            setPassword(event.target.value);
            clearFeedback();
          }}
          type="password"
          autoComplete="current-password"
          placeholder="Enter your password"
          autoFocus={Boolean(email)}
          required
        />
      </FormField>
      <AppButton
        type="submit"
        fullWidth
        icon={<ArrowRightIcon />}
        busy={loading}
        disabled={loading || authLoading || !email || !password}
      >
        {loading ? "Signing in..." : "Sign In"}
      </AppButton>
      <div className="d-flex justify-content-between gap-3">
        <button
          type="button"
          className="btn btn-link p-0"
          onClick={() => switchMode("code")}
          disabled={loading}
        >
          Sign in with a verification code
        </button>
        <Link href={recoverHref}>Forgot password?</Link>
      </div>
      {legalNotice}
    </form>
  );
}
