import AppButton from "@/components/ui/AppButton";
import {
  AvailabilityChoice,
  startingAvailabilityValue,
} from "@/components/availability/Availability";
import { SaveIcon, VerifiedIcon } from "@/components/ui/icons";
import ScheduleChannelEditor from "@/components/schedule/ScheduleChannelEditor";
import { useDrawerFocus } from "@/components/organizer/useDrawerFocus";
import {
  ManagedScheduleAccess,
  ManagedScheduleFeedback,
} from "@/components/organizer/ManagedScheduleNotices";

const CLOSED_NOTE =
  "Availability can only be edited while this event is active.";

/**
 * The organizer's schedule editor for one participant (or for their own
 * row). `responsesOpen` false locks the grid with `lockReason` as the note;
 * `leftOut` notes that the person is not counted in the results (their
 * schedule still saves), with `onCountIn` to bring them back while
 * `countInAllowed` (the roster can change) holds; `saved` turns Cancel into
 * Close once a save has landed.
 */
export function ManagedScheduleDrawer({
  event,
  mode,
  participant,
  inperson,
  virtual,
  availabilityValue,
  onAvailabilityValueChange,
  responsesOpen,
  lockReason = CLOSED_NOTE,
  leftOut = false,
  countInAllowed = true,
  saved = false,
  saving,
  error,
  status,
  conflictParticipant,
  onInpersonPaint,
  onVirtualPaint,
  onCopy,
  onCountIn,
  onSaveDraft,
  onSubmit,
  onReloadLatest,
  onClose,
}) {
  const { closeButtonRef, drawerRef } = useDrawerFocus({
    saving,
    onClose,
    participant,
  });

  if (!participant) return null;

  // The organizer's own row: they answer for themselves, under the name on
  // their account, so there is nobody to act for.
  const ownResponse = Boolean(participant.isOrganizer);
  const editingLocked =
    !responsesOpen || saving || Boolean(conflictParticipant);
  const actionsLocked = editingLocked;
  // A full account stays organizer-editable only until the person responds
  // themselves; organizer-managed and temporary rows are always shared.
  const fullAccount =
    !participant.organizerManaged && participant.accountAccess === "full";
  const eyebrow = ownResponse
    ? "Your own response"
    : participant.organizerManaged
      ? "Organizer-managed participant"
      : fullAccount
        ? "Full account · not responded yet"
        : "Temporary participant";

  return (
    <div className="app-drawer-layer managed-drawer-layer">
      <button
        type="button"
        className="app-drawer-backdrop managed-drawer-backdrop"
        aria-label="Close schedule editor"
        onClick={onClose}
        disabled={saving}
      />
      <aside
        ref={drawerRef}
        className="app-drawer managed-drawer"
        role="dialog"
        aria-modal="true"
        aria-labelledby="managed-drawer-title"
      >
        <header className="app-drawer__header managed-drawer__header">
          <div className="min-w-0">
            <span className="eyebrow">{eyebrow}</span>
            <h2 id="managed-drawer-title">
              {ownResponse
                ? "Edit my schedule"
                : `Edit ${participant.name}'s schedule`}
            </h2>
          </div>
          <button
            ref={closeButtonRef}
            type="button"
            className="btn-close managed-drawer__close"
            aria-label="Close schedule editor"
            onClick={onClose}
            disabled={saving}
          />
        </header>

        <div className="app-drawer__body managed-drawer__body">
          <ManagedScheduleAccess
            ownResponse={ownResponse}
            participant={participant}
            fullAccount={fullAccount}
            leftOut={leftOut}
            onCountIn={onCountIn}
            saving={saving}
            responsesOpen={responsesOpen}
            countInAllowed={countInAllowed}
          />

          <div className="schedule-toolbar__group">
            <p className="schedule-toolbar__label">Mark times as</p>
            <AvailabilityChoice
              label="Availability status"
              value={availabilityValue}
              onChange={onAvailabilityValueChange}
              disabled={editingLocked}
              virtual={mode === "virtual"}
              className="flex-wrap"
            />
          </div>

          <ScheduleChannelEditor
            mode={mode}
            slotGroups={event.slotGroups}
            inperson={inperson}
            virtual={virtual}
            startingValue={startingAvailabilityValue(event)}
            readOnly={editingLocked}
            onInpersonPaint={onInpersonPaint}
            onVirtualPaint={onVirtualPaint}
            onCopy={onCopy}
            legend={false}
          />

          <ManagedScheduleFeedback
            responsesOpen={responsesOpen}
            lockReason={lockReason}
            error={error}
            conflictParticipant={conflictParticipant}
            onReloadLatest={onReloadLatest}
            status={status}
          />
        </div>

        <footer className="app-drawer__footer managed-drawer__footer">
          <AppButton variant="outlined" onClick={onClose} disabled={saving}>
            {saved ? "Close" : "Cancel"}
          </AppButton>
          <AppButton
            variant="outlined"
            icon={<SaveIcon />}
            onClick={onSaveDraft}
            disabled={actionsLocked}
          >
            {saving ? "Saving..." : "Save draft"}
          </AppButton>
          <AppButton
            variant="filled"
            icon={<VerifiedIcon />}
            onClick={onSubmit}
            disabled={actionsLocked}
          >
            {saving ? "Saving..." : ownResponse ? "Submit" : "Submit on behalf"}
          </AppButton>
        </footer>
      </aside>
    </div>
  );
}
