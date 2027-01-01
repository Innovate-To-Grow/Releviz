"use client";

import { useId } from "react";
import Alert from "@/components/feedback/Alert";
import AppButton from "@/components/ui/AppButton";
import { AddIcon, SendIcon } from "@/components/ui/icons";
import Drawer from "@/components/participants/controls/Drawer";
import { useNewPerson } from "@/components/participants/people/useNewPerson";
import { AddedPerson } from "@/components/participants/people/AddedPerson";
import { AddPersonFields } from "@/components/participants/people/AddPersonFields";

/**
 * Side drawer for adding people one after another. Each attempt carries one
 * idempotency key that survives a retry of the same values and is replaced
 * as soon as a field changes or the add succeeds. After a success the
 * fields clear, Full name gets focus and the outcome is shown at the top.
 * `dialogOpen` says the parent has a dialog of its own open above the panel
 * (the send dialog), so Escape and Tab are left to it.
 *
 * Nothing is emailed from here: `Add and send invitation` adds the person
 * and then hands them to `onSendInvitation`, which reviews the invitation
 * and resolves true once it is sent (false when the review is closed
 * without sending, which leaves `Send invitation` on the result line).
 */
export default function AddPersonPanel({
  organizerEmail = "",
  addMyselfAvailable = false,
  readOnly = false,
  dialogOpen = false,
  onAdd,
  onOpenPerson,
  onEnterSchedule,
  onAddMyself,
  onSendInvitation = null,
  onClose,
}) {
  const ids = useId();
  const formId = `${ids}-form`;
  const model = useNewPerson({ readOnly, onAdd, onSendInvitation });
  const {
    noEmail,
    busy,
    locked,
    busyAction,
    submit,
    result,
    canSendLater,
    invite,
  } = model;

  return (
    <Drawer
      title="Add a person"
      onClose={onClose}
      busy={busy}
      dialogOpen={dialogOpen}
      closeLabel="Close add person"
      className="participants-add-panel"
      footer={
        <>
          {addMyselfAvailable && (
            <p className="small text-secondary mb-0 me-auto align-self-center">
              Answering this event yourself?{" "}
              <button
                type="button"
                className="btn btn-link btn-sm p-0 align-baseline"
                disabled={locked}
                onClick={onAddMyself}
              >
                Add myself
              </button>
            </p>
          )}
          <AppButton variant="text" onClick={onClose} disabled={busy}>
            Done
          </AppButton>
          {!noEmail && (
            <AppButton
              variant="outlined"
              icon={<SendIcon />}
              busy={busyAction === "send"}
              disabled={locked}
              onClick={() => void submit(true)}
            >
              Add and send invitation
            </AppButton>
          )}
          <AppButton
            type="submit"
            form={formId}
            icon={<AddIcon />}
            busy={busyAction === "add"}
            disabled={locked}
          >
            Add
          </AppButton>
        </>
      }
    >
      {result && (
        <AddedPerson
          result={result}
          onEnterSchedule={onEnterSchedule}
          onOpenPerson={onOpenPerson}
          canSendLater={canSendLater}
          invite={invite}
        />
      )}
      {readOnly && (
        <Alert variant="warning" role="status">
          This event is not taking changes right now, so nobody can be added.
        </Alert>
      )}
      <AddPersonFields
        formId={formId}
        ids={ids}
        organizerEmail={organizerEmail}
        {...model}
      />
    </Drawer>
  );
}
