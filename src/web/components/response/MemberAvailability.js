import Alert from "@/components/feedback/Alert";
import AppButton from "@/components/ui/AppButton";
import {
  AVAILABILITY_CHOICES,
  AvailabilityChoice,
} from "@/components/availability/Availability";
import { TimezoneIcon } from "@/components/ui/icons";
import ScheduleChannelEditor from "@/components/schedule/ScheduleChannelEditor";
import { BLOCKED_SLOTS_NOTE } from "@/lib/availability/channels";

export function MemberAvailability({
  event,
  painting,
  draft,
  responseChangesDisabled,
}) {
  const {
    mode,
    availabilityValue,
    setAvailabilityValue,
    startingValue,
    startingLabel,
    fillAll,
    hasBlockedSlots,
    handleInpersonPaint,
    handleVirtualPaint,
    copySchedule,
  } = painting;
  const { scheduleInperson, scheduleVirtual } = draft;
  const activeChoiceLabel = AVAILABILITY_CHOICES.find(
    (choice) => choice.value === availabilityValue,
  )?.label;
  return (
    <>
      {" "}
      <div className="schedule-toolbar mb-0">
        <div className="schedule-toolbar__group">
          <AvailabilityChoice
            value={availabilityValue}
            onChange={setAvailabilityValue}
            disabled={responseChangesDisabled}
            label="Availability status"
            virtual={mode === "virtual"}
            className="flex-wrap"
          />
        </div>
        <div className="schedule-toolbar__actions">
          <AppButton
            onClick={() => fillAll(availabilityValue)}
            variant="outlined"
            size="sm"
            disabled={responseChangesDisabled}
          >
            Apply {activeChoiceLabel} to all
          </AppButton>
          <AppButton
            onClick={() => fillAll(startingValue)}
            variant="outlined"
            size="sm"
            disabled={responseChangesDisabled}
          >
            Mark all {startingLabel}
          </AppButton>
        </div>
        <p className="w-100 mb-0 small text-secondary d-flex flex-wrap align-items-center gap-2">
          <span className="d-inline-flex align-items-center gap-1">
            <span className="icon-inline" aria-hidden="true">
              <TimezoneIcon />
            </span>
            Times shown in {event.timezone || "UTC"}
          </span>
          <span aria-hidden="true">·</span>
          <span>Your changes save automatically.</span>
        </p>
      </div>
      {hasBlockedSlots && (
        <Alert
          variant="info"
          role="note"
          className="participant-blocked-notice"
        >
          {BLOCKED_SLOTS_NOTE}
        </Alert>
      )}
      <ScheduleChannelEditor
        mode={mode}
        slotGroups={event.slotGroups}
        inperson={scheduleInperson}
        virtual={scheduleVirtual}
        startingValue={startingValue}
        readOnly={responseChangesDisabled}
        onInpersonPaint={handleInpersonPaint}
        onVirtualPaint={handleVirtualPaint}
        onCopy={copySchedule}
        legend={false}
      />
    </>
  );
}
