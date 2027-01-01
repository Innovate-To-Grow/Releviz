import { useState } from "react";
import Alert from "@/components/feedback/Alert";
import AppButton from "@/components/ui/AppButton";
import FormField from "@/components/ui/FormField";
import { ChevronDownIcon, DeleteIcon, SendIcon } from "@/components/ui/icons";
import { requestAccountDeletionCode } from "@/lib/api/auth";
import { SectionIntro } from "@/components/settings/SectionIntro";

export function DeleteAccountPanel({
  handleDeleteAccount,
  deleteError,
  deleteStatus,
  deleteCodeSent,
  deleteCode,
  setDeleteCode,
  deleteConfirmation,
  setDeleteConfirmation,
  deleteAction,
}) {
  return (
    <form
      id="danger-zone"
      className="settings-disclosure settings-danger-zone"
      onSubmit={handleDeleteAccount}
    >
      <details className="disclosure border-danger-subtle">
        <summary>
          <SectionIntro
            index="04"
            title="Delete account"
            titleClassName="text-danger-emphasis"
            inSummary
          >
            Permanently remove your sign-in details and profile. This cannot be
            undone.
          </SectionIntro>
          <span className="disclosure__chevron" aria-hidden="true">
            <ChevronDownIcon />
          </span>
        </summary>
        <div className="disclosure__content d-flex flex-column gap-3">
          <Alert variant="warning" role="note">
            Every session will be revoked and your identity will be anonymized
            in retained scheduling records.
          </Alert>
          {deleteError && <Alert variant="danger">{deleteError}</Alert>}
          {deleteStatus && <Alert variant="info">{deleteStatus}</Alert>}
          {deleteCodeSent && (
            <FormField label="Confirmation code">
              <input
                className="form-control"
                value={deleteCode}
                onChange={(event) => setDeleteCode(event.target.value)}
                inputMode="numeric"
                autoComplete="one-time-code"
                pattern="[0-9]{6}"
                maxLength={6}
                required
              />
            </FormField>
          )}
          <FormField label="Type DELETE to confirm">
            <input
              className="form-control"
              value={deleteConfirmation}
              onChange={(event) => setDeleteConfirmation(event.target.value)}
              autoComplete="off"
              spellCheck="false"
              required
            />
          </FormField>
          <div className="d-flex flex-wrap justify-content-end gap-2">
            <AppButton
              type="submit"
              variant="danger"
              className="app-btn-danger"
              icon={deleteCodeSent ? <DeleteIcon /> : <SendIcon />}
              busy={deleteAction}
              disabled={
                deleteAction ||
                deleteConfirmation !== "DELETE" ||
                (deleteCodeSent && deleteCode.length !== 6)
              }
            >
              {deleteAction
                ? deleteCodeSent
                  ? "Deleting..."
                  : "Sending code..."
                : deleteCodeSent
                  ? "Delete account permanently"
                  : "Email a confirmation code"}
            </AppButton>
          </div>
        </div>
      </details>
    </form>
  );
}

export function useDeleteAccount({ deleteAccount }) {
  const [deleteConfirmation, setDeleteConfirmation] = useState("");
  const [deleteCode, setDeleteCode] = useState("");
  const [deleteCodeSent, setDeleteCodeSent] = useState(false);
  const [deleteStatus, setDeleteStatus] = useState("");
  const [deleteError, setDeleteError] = useState("");
  const [deleteAction, setDeleteAction] = useState(false);

  const handleDeleteAccount = async (event) => {
    event.preventDefault();
    setDeleteError("");
    setDeleteStatus("");
    setDeleteAction(true);
    try {
      if (!deleteCodeSent) {
        await requestAccountDeletionCode();
        setDeleteCodeSent(true);
        setDeleteStatus(
          "We emailed a confirmation code. Enter it to delete your account.",
        );
        setDeleteAction(false);
        return;
      }
      await deleteAccount({ code: deleteCode });
    } catch (err) {
      setDeleteError(err.message || "Unable to delete your account.");
      setDeleteAction(false);
    }
  };

  return {
    deleteConfirmation,
    setDeleteConfirmation,
    deleteCode,
    setDeleteCode,
    deleteCodeSent,
    deleteStatus,
    deleteError,
    deleteAction,
    handleDeleteAccount,
  };
}
