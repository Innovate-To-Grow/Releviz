import FormField from "@/components/ui/FormField";
import { ChevronDownIcon } from "@/components/ui/icons";
import {
  controlClass,
  FieldError,
} from "@/components/eventForm/fields/Controls";

export function AdvancedFields({
  fields,
  SectionHeading,
  AdvancedHeading,
  advancedSectionClassName,
  advancedOpen,
  setAdvancedOpen,
}) {
  const { values, changeField, fieldErrors, clearFieldError } = fields;
  const { slotMinutes, remindersEnabled, reminderHoursBefore } = values;

  return (
    <details
      className="disclosure create-event-disclosure"
      open={advancedOpen}
      onToggle={(event) => setAdvancedOpen(event.currentTarget.open)}
    >
      <summary>
        <div className="disclosure__summary-copy d-flex align-items-start gap-3">
          <span className="section-index" aria-hidden="true">
            03
          </span>
          <div className="min-w-0">
            <SectionHeading className="h5 mb-1">
              Advanced options
            </SectionHeading>
            <p className="mb-0">
              Fine-tune the slot length and the reminder emails.
            </p>
          </div>
        </div>
        <span className="disclosure__chevron" aria-hidden="true">
          <ChevronDownIcon />
        </span>
      </summary>

      <div className="disclosure__content">
        <section
          className={advancedSectionClassName}
          aria-labelledby="advanced-settings-heading"
        >
          <div className="form-section__copy">
            <div className="min-w-0">
              <AdvancedHeading id="advanced-settings-heading" className="h6">
                Fine tuning
              </AdvancedHeading>
              <p>
                Adjust the availability grid and the automatic reminders when
                the defaults are not enough.
              </p>
            </div>
          </div>
          <div className="form-section__fields">
            <div className="form-row-2">
              <FormField id="slot-minutes" label="Slot Duration">
                <select
                  className="form-select"
                  aria-label="Slot Duration"
                  value={String(slotMinutes)}
                  onChange={(event) =>
                    changeField("slotMinutes", Number(event.target.value))
                  }
                >
                  <option value="15">15 minutes</option>
                  <option value="30">30 minutes</option>
                </select>
              </FormField>
            </div>
            <p className="form-text mb-0">
              Slot duration controls the availability grid. Participants only
              ever see their own calendar.
            </p>

            <div className="form-row-2">
              <FormField
                id="reminder-hours"
                label="Reminder Hours Before Deadline"
                data-error-field="reminderHours"
              >
                {(fieldProps) => (
                  <>
                    <input
                      {...fieldProps}
                      className={controlClass(
                        "form-control",
                        fieldErrors.reminderHours,
                      )}
                      aria-label="Reminder Hours Before Deadline"
                      type="number"
                      min="0"
                      max="720"
                      value={reminderHoursBefore}
                      aria-invalid={
                        fieldErrors.reminderHours ? "true" : undefined
                      }
                      aria-describedby={
                        fieldErrors.reminderHours
                          ? "reminder-hours-error"
                          : undefined
                      }
                      onChange={(event) => {
                        changeField(
                          "reminderHoursBefore",
                          Number(event.target.value),
                        );
                        clearFieldError("reminderHours");
                      }}
                    />
                    <FieldError
                      id="reminder-hours-error"
                      message={fieldErrors.reminderHours}
                    />
                  </>
                )}
              </FormField>
            </div>
            <div className="form-check">
              <input
                className="form-check-input"
                type="checkbox"
                id="reminders-enabled"
                checked={remindersEnabled}
                onChange={(event) =>
                  changeField("remindersEnabled", event.target.checked)
                }
              />
              <label className="form-check-label" htmlFor="reminders-enabled">
                Send reminder emails before the deadline
              </label>
            </div>
            <p className="form-text mb-0">
              Automatic reminders go out before the response deadline, so they
              only apply once one is set.
            </p>
          </div>
        </section>
      </div>
    </details>
  );
}
