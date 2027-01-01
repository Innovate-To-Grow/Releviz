import { useMemo } from "react";
import {
  dateFromMs,
  groupKind,
  localDateOf,
  startableRows,
  upcomingColumns,
} from "@/lib/meetingWindows";
import { useCalendarSlots } from "@/components/meetingCalendar/model/useCalendarSlots";

// Weekly events list their enabled weekdays over this many weeks.
export const OTHER_TIMES_WEEKS = 4;

/**
 * The days on which a meeting can still start, for Other times and the
 * Finalize prompt: `{ k, weekly, days, today }`. Weekly events look ahead
 * OTHER_TIMES_WEEKS weeks from the event-local today.
 */
export function useStartableDays(event, now) {
  const { groups, timeZone, resolver, k } = useCalendarSlots(event);
  let today;
  try {
    today = localDateOf(new Date(now).toISOString(), timeZone);
  } catch {
    today = dateFromMs(now);
  }
  // The columns change with the day; which rows can start, with the minute.
  const columns = useMemo(
    () =>
      upcomingColumns({ groups, resolver, today, weeks: OTHER_TIMES_WEEKS }),
    [groups, resolver, today],
  );
  const days = useMemo(
    () => (k < 1 ? [] : startableRows(columns, k, now)),
    [columns, k, now],
  );
  return { k, weekly: groupKind(groups) === "weekday", days, today };
}
