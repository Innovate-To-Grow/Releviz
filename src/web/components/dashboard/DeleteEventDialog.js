import Alert from "@/components/feedback/Alert";
import AppButton from "@/components/ui/AppButton";
import FormField from "@/components/ui/FormField";
import Modal from "@/components/ui/Modal";
import { DeleteIcon } from "@/components/ui/icons";

export function DeleteEventDialog({
  deleteTarget,
  actionCode,
  deleteConfirmation,
  handleDelete,
  closeDeletePanel,
  error,
  setDeleteConfirmation,
}) {
  const deleting = Boolean(deleteTarget) && actionCode === deleteTarget.code;

  const confirmationMismatch =
    Boolean(deleteTarget) &&
    deleteConfirmation.length > 0 &&
    deleteConfirmation !== deleteTarget.code;

  return (
    <Modal
      as="form"
      onSubmit={handleDelete}
      title={`Delete ${deleteTarget.name}?`}
      labelledBy="delete-event-heading"
      size="md"
      onClose={closeDeletePanel}
      busy={deleting}
      footer={
        <>
          <AppButton
            variant="text"
            onClick={closeDeletePanel}
            disabled={deleting}
          >
            Cancel
          </AppButton>
          <AppButton
            type="submit"
            variant="danger-filled"
            icon={<DeleteIcon />}
            busy={deleting}
            disabled={deleting || deleteConfirmation !== deleteTarget.code}
          >
            {deleting ? "Deleting..." : "Delete event permanently"}
          </AppButton>
        </>
      }
    >
      {error && (
        <Alert variant="danger" role="alert" className="mb-3">
          {error}
        </Alert>
      )}
      <p>
        This permanently removes the event, participant responses, invitations,
        final meeting, and queued event emails. This action cannot be undone.
      </p>
      <FormField
        id="delete-event-confirmation"
        label={
          <>
            Type <strong>{deleteTarget.code}</strong> to confirm
          </>
        }
        // Mirrors the backend rejection in
        // src/api/apps/scheduling/services/events/mutations.py.
        error={
          confirmationMismatch
            ? "Type the event code exactly to confirm deletion"
            : null
        }
      >
        <input
          type="text"
          className="form-control"
          aria-label="Event code confirmation"
          data-autofocus
          autoComplete="off"
          value={deleteConfirmation}
          onChange={(event) => setDeleteConfirmation(event.target.value)}
        />
      </FormField>
    </Modal>
  );
}
