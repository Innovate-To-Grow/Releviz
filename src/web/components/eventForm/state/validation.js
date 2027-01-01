export const ERROR_FIELD_ORDER = [
  "eventName",
  "daySelection",
  "timeRange",
  "eventTimezone",
  "meetingDuration",
  "reminderHours",
];

export const ADVANCED_ERROR_FIELDS = new Set(["reminderHours"]);

export function focusInvalidField(fieldName) {
  window.setTimeout(() => {
    const field = document.querySelector(`[data-error-field="${fieldName}"]`);
    if (!field) return;

    if (typeof field.scrollIntoView === "function") {
      field.scrollIntoView({ behavior: "smooth", block: "center" });
    }

    field.querySelector("input, select, button")?.focus();
  }, 0);
}

export function validateEvent({
  name,
  startTime,
  endTime,
  meetingDurationMinutes,
  slotMinutes,
  daySelectionType,
  selectedDays,
  specificDates,
  eventTimezone,
  reminderHoursBefore,
}) {
  const nextFieldErrors = {};
  const addFieldError = (fieldName, message) => {
    if (!nextFieldErrors[fieldName]) nextFieldErrors[fieldName] = message;
  };

  if (!name.trim()) addFieldError("eventName", "Event name is required");
  // Location is optional — backend defaults to "TBD" for non-virtual events
  const toMinutes = (value) => {
    const [hour, minute] = value.split(":").map(Number);
    return hour * 60 + minute;
  };
  let windowMinutes = null;

  if (!startTime || !endTime) {
    addFieldError("timeRange", "Choose both a start time and an end time");
  } else {
    const startMinutes = toMinutes(startTime);
    const endMinutes = toMinutes(endTime);
    windowMinutes =
      endMinutes > startMinutes
        ? endMinutes - startMinutes
        : 24 * 60 - startMinutes + endMinutes;

    if (startMinutes === endMinutes) {
      addFieldError("timeRange", "Start and end times must be different");
    }
    if (startMinutes % slotMinutes || endMinutes % slotMinutes) {
      addFieldError(
        "timeRange",
        `Times must align to ${slotMinutes}-minute slots`,
      );
    }
  }

  if (
    !Number.isFinite(meetingDurationMinutes) ||
    meetingDurationMinutes < 15 ||
    meetingDurationMinutes > 480 ||
    meetingDurationMinutes % slotMinutes !== 0
  ) {
    addFieldError(
      "meetingDuration",
      `Meeting duration must be 15–480 minutes and align to ${slotMinutes}-minute slots`,
    );
  }
  if (
    windowMinutes !== null &&
    Number.isFinite(meetingDurationMinutes) &&
    meetingDurationMinutes > windowMinutes
  ) {
    addFieldError(
      "meetingDuration",
      "Meeting duration must fit within the configured daily time window",
    );
  }
  if (daySelectionType === "days_of_week" && selectedDays.length === 0) {
    addFieldError("daySelection", "Select at least one day");
  }
  if (daySelectionType === "specific_dates" && specificDates.length === 0) {
    addFieldError("daySelection", "Select at least one date");
  }
  if (!eventTimezone.trim()) {
    addFieldError("eventTimezone", "Event timezone is required");
  }
  if (
    !Number.isFinite(reminderHoursBefore) ||
    reminderHoursBefore < 0 ||
    reminderHoursBefore > 720
  ) {
    addFieldError(
      "reminderHours",
      "Reminder timing must be between 0 and 720 hours",
    );
  }
  return nextFieldErrors;
}
