import AppButton from "@/components/ui/AppButton";
import { AddIcon } from "@/components/ui/icons";
import { DAY_LABELS } from "@/lib/shared/constants";
import {
  LabelRow,
  ToggleChip,
  FieldError,
} from "@/components/eventForm/fields/Controls";

export function DayPicker({ fields, dateInput, setDateInput }) {
  const { values, changeField, fieldErrors, clearFieldError } = fields;
  const { selectedDays, daySelectionType, specificDates } = values;
  const toggleDay = (idx) => {
    clearFieldError("daySelection");
    changeField("selectedDays", (prev) =>
      prev.includes(idx)
        ? prev.filter((d) => d !== idx)
        : [...prev, idx].sort(),
    );
  };
  return (
    <div data-error-field="daySelection">
      <LabelRow>Day Selection</LabelRow>
      <div
        className="chip-group mb-2"
        role="group"
        aria-label="Day selection type"
        aria-describedby={
          fieldErrors.daySelection ? "day-selection-error" : undefined
        }
      >
        <ToggleChip
          label="Days of Week"
          active={daySelectionType === "days_of_week"}
          onClick={() => {
            changeField("daySelectionType", "days_of_week");
            clearFieldError("daySelection");
          }}
        />
        <ToggleChip
          label="Specific Dates"
          active={daySelectionType === "specific_dates"}
          onClick={() => {
            changeField("daySelectionType", "specific_dates");
            clearFieldError("daySelection");
          }}
        />
      </div>
      {daySelectionType === "days_of_week" ? (
        <div className="chip-group" role="group" aria-label="Days of the week">
          {DAY_LABELS.map((label, idx) => (
            <ToggleChip
              key={idx}
              label={label}
              active={selectedDays.includes(idx)}
              onClick={() => toggleDay(idx)}
            />
          ))}
        </div>
      ) : (
        <div className="d-flex flex-column gap-2">
          <div className="d-flex flex-wrap align-items-center gap-2">
            <input
              className="form-control w-auto"
              aria-label="Specific event date"
              type="date"
              value={dateInput}
              onChange={(e) => setDateInput(e.target.value)}
            />
            <AppButton
              variant="outlined"
              icon={<AddIcon />}
              onClick={() => {
                if (dateInput && !specificDates.includes(dateInput)) {
                  changeField("specificDates", (prev) =>
                    [...prev, dateInput].sort(),
                  );
                  setDateInput("");
                  clearFieldError("daySelection");
                }
              }}
            >
              Add date
            </AppButton>
          </div>
          {specificDates.length > 0 && (
            <ul
              className="list-unstyled d-flex flex-wrap gap-2 mb-0"
              aria-label="Selected dates"
            >
              {specificDates.map((d) => (
                <li key={d}>
                  <span className="badge rounded-pill bg-body-secondary text-body border fw-normal fs-6 d-inline-flex align-items-center gap-2 py-1 ps-3 pe-2">
                    {d}
                    <button
                      type="button"
                      className="btn-close"
                      aria-label={`Remove ${d}`}
                      onClick={() =>
                        changeField("specificDates", (prev) =>
                          prev.filter((x) => x !== d),
                        )
                      }
                    />
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
      <FieldError id="day-selection-error" message={fieldErrors.daySelection} />
    </div>
  );
}
