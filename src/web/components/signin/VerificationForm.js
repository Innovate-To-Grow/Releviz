import AppButton from "@/components/ui/AppButton";
import FormField from "@/components/ui/FormField";
import { ArrowRightIcon } from "@/components/ui/icons";
import { PanelHeader } from "@/components/signin/PanelHeader";

export function VerificationForm({
  handleVerify,
  alerts,
  sentEmail,
  code,
  updateCode,
  secondsRemaining,
  loading,
  authLoading,
  resendCode,
  backToEmail,
}) {
  return (
    <form
      key="verify"
      className="auth-panel"
      onSubmit={handleVerify}
      noValidate
    >
      <PanelHeader
        title="Verify Your Identity"
        subtitle="Enter the 6-digit code from your email to continue signing in or setting up your account."
      />
      {alerts}
      <p className="mb-0">
        <span className="text-secondary">Sending to</span>{" "}
        <strong>{sentEmail}</strong>
      </p>
      <p className="small text-secondary mb-0">
        Email can take a few minutes. Check your spam or junk folder. If you
        requested another code, use the newest email.
      </p>
      <FormField label="Verification Code">
        <input
          className="form-control"
          value={code}
          onChange={updateCode}
          type="text"
          inputMode="numeric"
          pattern="\d{6}"
          maxLength={6}
          autoComplete="one-time-code"
          placeholder="000000"
          autoFocus
          required
        />
      </FormField>
      <AppButton
        type="submit"
        fullWidth
        icon={<ArrowRightIcon />}
        busy={loading}
        disabled={loading || authLoading || code.length !== 6}
      >
        {loading ? "Verifying..." : "Continue"}
      </AppButton>
      <div className="d-flex justify-content-between gap-3">
        <button
          type="button"
          className="btn btn-link p-0"
          onClick={resendCode}
          disabled={loading || secondsRemaining > 0}
        >
          {secondsRemaining > 0
            ? `Resend code in ${secondsRemaining}s`
            : "Resend code"}
        </button>
        <button
          type="button"
          className="btn btn-link p-0"
          onClick={backToEmail}
          disabled={loading}
        >
          Back
        </button>
      </div>
    </form>
  );
}
