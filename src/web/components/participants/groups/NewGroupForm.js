import { useState } from "react";
import Alert from "@/components/feedback/Alert";
import AppButton from "@/components/ui/AppButton";
import { CheckIcon } from "@/components/ui/icons";

export function NewGroupForm({
  submitCreate,
  locked,
  busy,
  createBusy,
  readOnly = false,
  inPicker = false,
  creation,
}) {
  const {
    creating,
    setCreating,
    newName,
    setNewName,
    createError,
    setCreateError,
    cancelCreate,
  } = creation;
  const createForm = creating ? (
    <form
      className="participants-inline-form"
      noValidate
      onSubmit={submitCreate}
    >
      <input
        type="text"
        className={`form-control form-control-sm${createError ? " is-invalid" : ""}`}
        aria-label="New group name"
        maxLength={100}
        value={newName}
        disabled={locked}
        autoFocus
        onChange={(event) => {
          setNewName(event.target.value);
          setCreateError("");
        }}
        onKeyDown={(event) => stopEscape(event, cancelCreate)}
      />
      <AppButton
        type="submit"
        size="sm"
        icon={inPicker ? undefined : <CheckIcon />}
        busy={createBusy}
        disabled={locked}
      >
        Create
      </AppButton>
      <AppButton
        size="sm"
        variant="text"
        disabled={busy}
        onClick={cancelCreate}
      >
        Cancel
      </AppButton>
      {createError &&
        (inPicker ? (
          <Alert variant="danger" role="alert" className="w-100 mt-2">
            {createError}
          </Alert>
        ) : (
          <span className="small text-danger w-100" role="alert">
            {createError}
          </span>
        ))}
    </form>
  ) : (
    !readOnly && (
      <AppButton
        variant="text"
        size="sm"
        className="p-0"
        disabled={busy}
        onClick={() => setCreating(true)}
      >
        + New group
      </AppButton>
    )
  );
  return createForm;
}
export function useGroupCreation() {
  const [creating, setCreating] = useState(false);
  const [newName, setNewName] = useState("");
  const [createError, setCreateError] = useState("");
  const cancelCreate = () => {
    setCreating(false);
    setNewName("");
    setCreateError("");
  };
  return {
    creating,
    setCreating,
    newName,
    setNewName,
    createError,
    setCreateError,
    cancelCreate,
  };
}
export const stopEscape = (event, cancel) => {
  if (event.key === "Escape") {
    event.stopPropagation();
    cancel();
  }
};
