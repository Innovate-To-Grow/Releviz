import FormField from "@/components/ui/FormField";
import {
  controlClass,
  FieldError,
} from "@/components/eventForm/fields/Controls";
import { DayPicker } from "@/components/eventForm/fields/DayPicker";

export function ScheduleFields({
  fields,
  SectionHeading,
  sectionClassName,
  dateInput,
  setDateInput,
}) {
  const { values, changeField, fieldErrors, clearFieldError } = fields;
  const { name, startTime, endTime, slotMinutes } = values;

  return (
    <section
      className={sectionClassName}
      aria-labelledby="schedule-fields-heading"
    >
      <div className="form-section__copy">
        <span className="section-index" aria-hidden="true">
          01
        </span>
        <div className="min-w-0">
          <SectionHeading id="schedule-fields-heading" className="h5">
            Schedule
          </SectionHeading>
          <p>
            Name the event, then choose the days and time range people can
            respond to.
          </p>
        </div>
      </div>

      <div className="form-section__fields">
        <FormField
          id="event-name"
          label="Event Name"
          required
          data-error-field="eventName"
        >
          {(fieldProps) => (
            <>
              <input
                {...fieldProps}
                type="text"
                className={controlClass("form-control", fieldErrors.eventName)}
                value={name}
                maxLength={200}
                required
                autoComplete="off"
                onChange={(event) => {
                  changeField("name", event.target.value);
                  clearFieldError("eventName");
                }}
                aria-invalid={fieldErrors.eventName ? "true" : undefined}
                aria-describedby={
                  fieldErrors.eventName ? "event-name-error" : undefined
                }
              />
              <FieldError
                id="event-name-error"
                message={fieldErrors.eventName}
              />
            </>
          )}
        </FormField>

        <DayPicker
          fields={fields}
          dateInput={dateInput}
          setDateInput={setDateInput}
        />

        <div data-error-field="timeRange">
          <div className="form-row-2">
            {/* Render-function children keep the explicit aria-invalid /
                  aria-describedby below; FormField's element-child merge
                  would overwrite them with its own (empty) values. */}
            <FormField id="event-start-time" label="Start Time">
              {(fieldProps) => (
                <input
                  {...fieldProps}
                  className={controlClass(
                    "form-control",
                    fieldErrors.timeRange,
                  )}
                  aria-label="Start Time"
                  type="time"
                  step={slotMinutes * 60}
                  value={startTime}
                  aria-invalid={fieldErrors.timeRange ? "true" : undefined}
                  aria-describedby={
                    fieldErrors.timeRange ? "time-range-error" : undefined
                  }
                  onChange={(event) => {
                    changeField("startTime", event.target.value);
                    clearFieldError("timeRange");
                  }}
                />
              )}
            </FormField>
            <FormField id="event-end-time" label="End Time">
              {(fieldProps) => (
                <input
                  {...fieldProps}
                  className={controlClass(
                    "form-control",
                    fieldErrors.timeRange,
                  )}
                  aria-label="End Time"
                  type="time"
                  step={slotMinutes * 60}
                  value={endTime}
                  aria-invalid={fieldErrors.timeRange ? "true" : undefined}
                  aria-describedby={
                    fieldErrors.timeRange ? "time-range-error" : undefined
                  }
                  onChange={(event) => {
                    changeField("endTime", event.target.value);
                    clearFieldError("timeRange");
                  }}
                />
              )}
            </FormField>
          </div>
          <FieldError id="time-range-error" message={fieldErrors.timeRange} />
          <div className="form-text">
            An end time earlier than the start time creates an overnight window.
          </div>
        </div>
      </div>
    </section>
  );
}
