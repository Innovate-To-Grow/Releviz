import ScheduleChannelEditor from "@/components/schedule/ScheduleChannelEditor";
import Alert from "@/components/feedback/Alert";
import AppButton from "@/components/ui/AppButton";
import { AvailabilityChoice } from "@/components/availability/Availability";
import { TimezoneIcon } from "@/components/ui/icons";
import { BLOCKED_SLOTS_NOTE } from "@/lib/availability/channels";

export function TemporaryEditor({ event, availability, draft, leavingPage }) {
  const { responseChangesDisabled, painting } = availability;
  const {
    availabilityValue,
    setAvailabilityValue,
    startingValue,
    startingLabel,
    mode,
    hasBlockedSlots,
    fillAll,
    handleInpersonPaint,
    handleVirtualPaint,
    copySchedule,
  } = painting;
  const { scheduleInperson, scheduleVirtual, saveConflict } = draft;
  return (
    <>
      {" "}
      <div>
        <div className="schedule-toolbar mb-2">
          <div className="schedule-toolbar__group">
            <p className="schedule-toolbar__label">Mark times as</p>
            <AvailabilityChoice
              value={availabilityValue}
              onChange={setAvailabilityValue}
              disabled={responseChangesDisabled || leavingPage}
              label="Availability status"
              virtual={mode === "virtual"}
              className="flex-wrap"
            />
          </div>
          <div className="schedule-toolbar__actions">
            <AppButton
              variant="outlined"
              size="sm"
              disabled={responseChangesDisabled || leavingPage}
              onClick={() => fillAll(availabilityValue)}
            >
              Apply to all
            </AppButton>
            <AppButton
              variant="outlined"
              size="sm"
              disabled={responseChangesDisabled || leavingPage}
              onClick={() => fillAll(startingValue)}
            >
              Mark all {startingLabel}
            </AppButton>
          </div>
        </div>
        <p className="small text-secondary mb-0">
          <span className="icon-inline me-1" aria-hidden="true">
            <TimezoneIcon />
          </span>
          Times shown in {event.timezone || "UTC"}
        </p>
      </div>
      {hasBlockedSlots && (
        <Alert variant="info" role="note">
          {BLOCKED_SLOTS_NOTE}
        </Alert>
      )}
      <ScheduleChannelEditor
        mode={mode}
        slotGroups={event.slotGroups || []}
        inperson={scheduleInperson}
        virtual={scheduleVirtual}
        startingValue={startingValue}
        readOnly={
          responseChangesDisabled || leavingPage || Boolean(saveConflict)
        }
        onInpersonPaint={handleInpersonPaint}
        onVirtualPaint={handleVirtualPaint}
        onCopy={copySchedule}
        legend={false}
      />
    </>
  );
}
