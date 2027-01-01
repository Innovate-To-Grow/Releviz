import { useMemo } from "react";
import FormField from "@/components/ui/FormField";
import { getTimezoneOptions } from "@/components/eventForm/state/timezones";
import {
  controlClass,
  FieldError,
} from "@/components/eventForm/fields/Controls";

export function DurationFields({ fields }) {
  const { values, changeField, fieldErrors, clearFieldError } = fields;
  const { eventTimezone, meetingDurationMinutes } = values;
  const timezoneOptions = useMemo(
    () => getTimezoneOptions(eventTimezone),
    [eventTimezone],
  );
  return (
    <div className="form-row-2">
      <FormField
        id="event-timezone"
        label="Event Timezone"
        data-error-field="eventTimezone"
      >
        {(fieldProps) => (
          <>
            <select
              {...fieldProps}
              className={controlClass("form-select", fieldErrors.eventTimezone)}
              aria-label="Event timezone"
              value={eventTimezone}
              aria-invalid={fieldErrors.eventTimezone ? "true" : undefined}
              aria-describedby={
                fieldErrors.eventTimezone ? "event-timezone-error" : undefined
              }
              onChange={(event) => {
                changeField("eventTimezone", event.target.value);
                clearFieldError("eventTimezone");
              }}
            >
              {timezoneOptions.map((timezone) => (
                <option key={timezone} value={timezone}>
                  {timezone}
                </option>
              ))}
            </select>
            <FieldError
              id="event-timezone-error"
              message={fieldErrors.eventTimezone}
            />
          </>
        )}
      </FormField>

      <FormField
        id="meeting-duration"
        label="Meeting Duration"
        data-error-field="meetingDuration"
      >
        {(fieldProps) => (
          <>
            <input
              {...fieldProps}
              className={controlClass(
                "form-control",
                fieldErrors.meetingDuration,
              )}
              aria-label="Meeting Duration"
              type="number"
              min="15"
              max="480"
              step="15"
              value={meetingDurationMinutes}
              aria-invalid={fieldErrors.meetingDuration ? "true" : undefined}
              aria-describedby={
                fieldErrors.meetingDuration
                  ? "meeting-duration-error"
                  : undefined
              }
              onChange={(event) => {
                changeField(
                  "meetingDurationMinutes",
                  Number(event.target.value),
                );
                clearFieldError("meetingDuration");
              }}
            />
            <FieldError
              id="meeting-duration-error"
              message={fieldErrors.meetingDuration}
            />
          </>
        )}
      </FormField>
    </div>
  );
}
