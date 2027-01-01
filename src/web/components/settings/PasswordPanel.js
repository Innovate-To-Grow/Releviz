import { useState } from "react";
import Alert from "@/components/feedback/Alert";
import AppButton from "@/components/ui/AppButton";
import FormField from "@/components/ui/FormField";
import { ChevronDownIcon, LockIcon } from "@/components/ui/icons";
import { SectionIntro } from "@/components/settings/SectionIntro";

export function PasswordPanel({
  handleChangePassword,
  passwordError,
  currentPassword,
  setCurrentPassword,
  newPassword,
  setNewPassword,
  newPasswordConfirm,
  setNewPasswordConfirm,
  passwordAction,
}) {
  return (
    <form
      id="password"
      className="settings-disclosure"
      onSubmit={handleChangePassword}
    >
      <details className="disclosure">
        <summary>
          <SectionIntro index="03" title="Change password" inSummary>
            Changing your password signs out every device, including this one.
          </SectionIntro>
          <span className="disclosure__chevron" aria-hidden="true">
            <ChevronDownIcon />
          </span>
        </summary>
        <div className="disclosure__content d-flex flex-column gap-3">
          {passwordError && <Alert variant="danger">{passwordError}</Alert>}
          <FormField label="Current password">
            <input
              className="form-control"
              value={currentPassword}
              onChange={(event) => setCurrentPassword(event.target.value)}
              type="password"
              autoComplete="current-password"
              required
            />
          </FormField>
          <FormField
            id="settings-password"
            label="New password"
            help="Use at least 8 characters."
          >
            <input
              className="form-control"
              value={newPassword}
              onChange={(event) => setNewPassword(event.target.value)}
              type="password"
              autoComplete="new-password"
              minLength={8}
              required
            />
          </FormField>
          <FormField label="Confirm new password">
            <input
              className="form-control"
              value={newPasswordConfirm}
              onChange={(event) => setNewPasswordConfirm(event.target.value)}
              type="password"
              autoComplete="new-password"
              minLength={8}
              required
            />
          </FormField>
          <div className="d-flex flex-wrap justify-content-end gap-2">
            <AppButton
              type="submit"
              icon={<LockIcon />}
              busy={passwordAction}
              disabled={passwordAction}
            >
              {passwordAction ? "Changing..." : "Change password"}
            </AppButton>
          </div>
        </div>
      </details>
    </form>
  );
}

export function usePasswordForm({ changePassword }) {
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [newPasswordConfirm, setNewPasswordConfirm] = useState("");
  const [passwordError, setPasswordError] = useState("");
  const [passwordAction, setPasswordAction] = useState(false);

  const handleChangePassword = async (event) => {
    event.preventDefault();
    setPasswordError("");
    if (newPassword !== newPasswordConfirm) {
      setPasswordError("New passwords do not match.");
      return;
    }
    setPasswordAction(true);
    try {
      await changePassword({
        currentPassword,
        newPassword,
        newPasswordConfirm,
      });
    } catch (err) {
      setPasswordError(err.message || "Unable to change your password.");
      setPasswordAction(false);
    }
  };

  return {
    currentPassword,
    setCurrentPassword,
    newPassword,
    setNewPassword,
    newPasswordConfirm,
    setNewPasswordConfirm,
    passwordError,
    passwordAction,
    handleChangePassword,
  };
}
