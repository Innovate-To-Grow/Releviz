"use client";

import { useId } from "react";
import Alert from "@/components/feedback/Alert";
import AppButton from "@/components/ui/AppButton";
import ConfirmDialog from "@/components/ui/ConfirmDialog";
import { CheckIcon, EditIcon } from "@/components/ui/icons";
import Drawer from "@/components/participants/controls/Drawer";
import { accountLine } from "@/lib/roster/participants";
import { usePersonDraft } from "@/components/participants/personDetails/usePersonDraft";
import { PersonNavigation } from "@/components/participants/personDetails/PersonNavigation";
import { PersonFields } from "@/components/participants/personDetails/PersonFields";

/**
 * Side drawer with everything about one participant: contact details,
 * groups, whether and how much they count, and their invitation. Save sends
 * only the fields that changed; leaving the panel with unsaved edits (closing
 * it, moving to another person or opening the schedule, which replaces this
 * panel) asks first. `dialogOpen` says the parent has a dialog of its own
 * open above the panel (a confirmation, the send dialog), so Escape and Tab
 * are left to it.
 */
export default function PersonPanel(props) {
  if (!props.participant) return null;
  return <PersonPanelForm key={props.participant.id} {...props} />;
}

function PersonPanelForm({
  participant,
  groups = [],
  position = null,
  onPrev,
  onNext,
  busy = false,
  error = "",
  conflict = null,
  readOnly = false,
  deadlinePassed = false,
  dialogOpen = false,
  onSave,
  onClose,
  onEditSchedule,
  onSendInvitation,
  onRemove,
  onOpenGroupPicker,
}) {
  const ids = useId();
  const p = participant;
  const editor = usePersonDraft({
    p,
    busy,
    readOnly,
    deadlinePassed,
    onPrev,
    onNext,
    onEditSchedule,
    onClose,
    onSave,
    onOpenGroupPicker,
  });
  const {
    title,
    guard,
    pending,
    pickerOpen,
    locked,
    dirty,
    localError,
    answersThemselves,
    confirmPending,
    setPending,
  } = editor;

  return (
    <>
      <Drawer
        title={title}
        subtitle={accountLine(p)}
        eyebrow={
          position ? (
            <PersonNavigation busy={busy} position={position} guard={guard} />
          ) : null
        }
        onClose={() => guard("close")}
        busy={busy}
        dialogOpen={dialogOpen || pending !== null || pickerOpen}
        closeLabel="Close details"
        className="participants-person-panel"
        footer={
          <>
            <AppButton
              variant="danger"
              className="me-auto"
              disabled={locked}
              onClick={() => onRemove?.(p)}
            >
              Remove from event…
            </AppButton>
            <AppButton
              variant="text"
              onClick={() => guard("close")}
              disabled={busy}
            >
              Cancel
            </AppButton>
            <AppButton
              type="submit"
              form={`${ids}-form`}
              icon={<CheckIcon />}
              busy={busy}
              disabled={locked || !dirty}
            >
              Save
            </AppButton>
          </>
        }
      >
        {conflict && (
          <Alert variant="warning" role="status">
            {conflict.message}
          </Alert>
        )}
        {(error || localError) && (
          <Alert variant="danger" role="alert">
            {error || localError}
          </Alert>
        )}
        <div className="participants-person__schedule">
          {answersThemselves ? (
            <span
              className="small text-secondary"
              title={`${p.name} answered with their own account, so only they can change it.`}
            >
              Answers themselves
            </span>
          ) : (
            <AppButton
              size="sm"
              variant="outlined"
              icon={<EditIcon />}
              disabled={busy}
              onClick={() => guard("schedule")}
            >
              {p.isOrganizer ? "Edit my schedule" : "Edit schedule"}
            </AppButton>
          )}
        </div>

        <PersonFields
          ids={ids}
          p={p}
          groups={groups}
          onSendInvitation={onSendInvitation}
          {...editor}
        />
      </Drawer>
      {pending && (
        <ConfirmDialog
          title="Discard your changes?"
          confirmLabel="Discard"
          cancelLabel="Keep editing"
          onConfirm={confirmPending}
          onClose={() => setPending(null)}
        >
          <p className="mb-0">
            Your changes to {p.name} haven&apos;t been saved.
          </p>
        </ConfirmDialog>
      )}
    </>
  );
}
