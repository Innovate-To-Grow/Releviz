import { useState } from "react";
import AppButton from "@/components/ui/AppButton";
import { CheckIcon } from "@/components/ui/icons";
import { groupNameError } from "@/lib/roster/participants";
import { stopEscape } from "@/components/participants/groups/NewGroupForm";

export function useGroupRename({ run, onRename }) {
  const [renaming, setRenaming] = useState(null);
  const [renameValue, setRenameValue] = useState("");
  const [renameError, setRenameError] = useState("");
  const startRename = (group) => {
    setRenaming(group.id);
    setRenameValue(group.name);
    setRenameError("");
  };

  const cancelRename = () => {
    setRenaming(null);
    setRenameError("");
  };

  const submitRename = async (group) => {
    const message = groupNameError(renameValue);
    if (message) {
      setRenameError(message);
      return;
    }
    const nextName = renameValue.trim();
    if (nextName === group.name) {
      cancelRename();
      return;
    }
    const renamed = await run(() => onRename(group, nextName));
    if (renamed !== false) cancelRename();
  };
  return {
    renaming,
    renameValue,
    renameError,
    setRenameValue,
    setRenameError,
    startRename,
    cancelRename,
    submitRename,
  };
}
export function GroupName({ group, named, label, busy, busyKey, rename }) {
  const {
    renaming,
    renameValue,
    renameError,
    setRenameValue,
    setRenameError,
    cancelRename,
    submitRename,
  } = rename;
  return (
    <th scope="row" className="participants-groups-table__name">
      {renaming === group.id && named ? (
        <div className="participants-inline-form">
          <input
            type="text"
            className={`form-control form-control-sm${renameError ? " is-invalid" : ""}`}
            aria-label={`New name for ${group.name}`}
            maxLength={100}
            value={renameValue}
            disabled={busy}
            autoFocus
            onChange={(event) => {
              setRenameValue(event.target.value);
              setRenameError("");
            }}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                event.preventDefault();
                void submitRename(group);
              } else stopEscape(event, cancelRename);
            }}
          />
          <AppButton
            size="sm"
            icon={<CheckIcon />}
            busy={busyKey === `rename:${group.id}`}
            disabled={busy}
            onClick={() => void submitRename(group)}
          >
            Save
          </AppButton>
          <AppButton
            size="sm"
            variant="text"
            disabled={busy}
            onClick={cancelRename}
          >
            Cancel
          </AppButton>
          {renameError && (
            <span className="small text-danger w-100" role="alert">
              {renameError}
            </span>
          )}
        </div>
      ) : (
        <span className={named ? "" : "text-secondary"}>{label}</span>
      )}
    </th>
  );
}
