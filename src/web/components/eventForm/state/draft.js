import {
  formatIsoForDateTimeLocal,
  zonedLocalDateTimeToIso,
} from "@/lib/shared/time";

export function eventValues(event, { defaultDays, defaultTimezone }) {
  const timezone = event?.timezone || defaultTimezone;
  return {
    name: event?.name || "",
    mode: event?.mode || "inperson",
    location: event?.location === "TBD" ? "" : event?.location || "",
    startTime: event?.startTime || "09:00",
    endTime: event?.endTime || "17:00",
    slotMinutes: event?.slotMinutes || 30,
    meetingDurationMinutes:
      event?.meetingDurationMinutes || event?.slotMinutes || 30,
    selectedDays: event?.days || defaultDays,
    daySelectionType: event?.daySelectionType || "days_of_week",
    specificDates: event?.specificDates || [],
    accessMode: event?.accessMode || "invite_only",
    startingAvailability: event?.startingAvailability || "available",
    eventTimezone: timezone,
    responseDeadline: event?.responseDeadline
      ? formatIsoForDateTimeLocal(
          event.responseDeadline,
          event.timezone || "UTC",
        )
      : "",
    remindersEnabled: event?.remindersEnabled !== false,
    reminderHoursBefore: event?.reminderHoursBefore ?? 24,
  };
}
export function eventPayload(values, editing) {
  const {
    name,
    mode,
    location,
    startTime,
    endTime,
    slotMinutes,
    meetingDurationMinutes,
    selectedDays,
    daySelectionType,
    specificDates,
    accessMode,
    startingAvailability,
    eventTimezone,
    responseDeadline,
    remindersEnabled,
    reminderHoursBefore,
  } = values;
  return {
    name: name.trim(),
    startTime,
    endTime,
    slotMinutes,
    days: daySelectionType === "days_of_week" ? selectedDays : [],
    mode,
    location: location.trim(),
    accessMode,
    startingAvailability,
    meetingDurationMinutes,
    daySelectionType,
    responseDeadline: responseDeadline
      ? zonedLocalDateTimeToIso(responseDeadline, eventTimezone.trim())
      : null,
    timezone: eventTimezone.trim(),
    remindersEnabled,
    reminderHoursBefore,
    ...(!editing ? { status: "active" } : {}),
    ...(daySelectionType === "specific_dates"
      ? { specificDates: [...specificDates].sort() }
      : {}),
  };
}
