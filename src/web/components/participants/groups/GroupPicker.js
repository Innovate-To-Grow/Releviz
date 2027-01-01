"use client";

import { useId, useState } from "react";
import AppButton from "@/components/ui/AppButton";
import Modal from "@/components/ui/Modal";
import { CheckIcon } from "@/components/ui/icons";
import MixedCheckbox from "@/components/participants/controls/MixedCheckbox";
import { groupNameError } from "@/lib/roster/participants";
import {
  useGroupCreation,
  NewGroupForm,
} from "@/components/participants/groups/NewGroupForm";
import {
  useGroupSelection,
  cycle,
} from "@/components/participants/groups/useGroupSelection";

/**
 * Tick the groups for one person or for everyone selected. Each group shows
 * its state (all, none or mixed), `Every group, including groups added
 * later` is a separate box that disables the rest while on, and a group can
 * be created from inside the picker. Apply sends only what changed.
 */
export default function GroupPicker({
  title,
  groups = [],
  state,
  counts = null,
  busy = false,
  onApply,
  onClose,
  onCreateGroup,
}) {
  const id = useId();

  const creation = useGroupCreation();
  const { newName, setCreateError, cancelCreate } = creation;
  const [createBusy, setCreateBusy] = useState(false);

  const {
    original,
    draft,
    setDraft,
    setCreated,
    allGroups,
    total,
    everyOn,
    stateOf,
    countOf,
    updates,
    hasChanges,
    toggleGroup,
  } = useGroupSelection({ state, groups, counts });

  const submitCreate = async (submitEvent) => {
    submitEvent.preventDefault();
    const message = groupNameError(newName);
    if (message) {
      setCreateError(message);
      return;
    }
    setCreateBusy(true);
    setCreateError("");
    try {
      const group = await onCreateGroup(newName.trim());
      setCreated((current) => [...current, group]);
      setDraft((current) => ({
        ...current,
        byGroup: { ...current.byGroup, [group.id]: "all" },
      }));
      cancelCreate();
    } catch (error) {
      setCreateError(error?.message || "The group could not be created.");
    } finally {
      setCreateBusy(false);
    }
  };

  const locked = busy || createBusy;

  return (
    <Modal
      size="md"
      title={title}
      busy={busy}
      onClose={onClose}
      className="participants-picker"
      footer={
        <>
          <AppButton variant="text" onClick={onClose} disabled={locked}>
            Cancel
          </AppButton>
          <AppButton
            icon={<CheckIcon />}
            busy={busy}
            disabled={locked || !hasChanges}
            onClick={() => onApply?.(updates)}
          >
            Apply
          </AppButton>
        </>
      }
    >
      <div className="form-check participants-picker__row participants-picker__all">
        <MixedCheckbox
          className="form-check-input"
          id={`${id}-all`}
          checked={everyOn}
          mixed={draft.allGroups === "mixed"}
          disabled={locked}
          aria-describedby={counts ? `${id}-all-count` : undefined}
          onChange={() =>
            setDraft((current) => ({
              ...current,
              allGroups: cycle(current.allGroups, original.allGroups),
            }))
          }
        />
        <label className="form-check-label" htmlFor={`${id}-all`}>
          Every group, including groups added later
        </label>
        {counts && (
          <span
            id={`${id}-all-count`}
            className="participants-picker__count text-secondary small"
          >
            {countOf(draft.allGroups, counts.allGroups)} of {total}
          </span>
        )}
      </div>
      <hr className="my-3" />
      {allGroups.length === 0 ? (
        <p className="small text-secondary mb-3">No groups yet.</p>
      ) : (
        <ul className="list-unstyled participants-picker__list mb-3">
          {allGroups.map((group) => {
            const value = stateOf(group.id);
            const inputId = `${id}-group-${group.id}`;
            return (
              <li
                key={group.id}
                className="form-check participants-picker__row"
              >
                <MixedCheckbox
                  className="form-check-input"
                  id={inputId}
                  checked={value === "all"}
                  mixed={value === "mixed"}
                  disabled={locked || everyOn}
                  aria-describedby={counts ? `${inputId}-count` : undefined}
                  onChange={() => toggleGroup(group.id)}
                />
                <label className="form-check-label" htmlFor={inputId}>
                  {group.name}
                </label>
                {counts && (
                  <span
                    id={`${inputId}-count`}
                    className="participants-picker__count text-secondary small"
                  >
                    {countOf(value, counts.byGroup?.[group.id])} of {total}
                  </span>
                )}
              </li>
            );
          })}
        </ul>
      )}
      <NewGroupForm
        inPicker
        submitCreate={submitCreate}
        creation={creation}
        busy={locked}
        createBusy={createBusy}
        locked={locked}
      />
    </Modal>
  );
}
