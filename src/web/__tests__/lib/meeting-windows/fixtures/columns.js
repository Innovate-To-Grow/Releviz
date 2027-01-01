import { buildColumns, normalizeSlotGroups } from "@/lib/meetingWindows";
import {
  utcResolver,
  LA,
} from "@/__tests__/lib/meeting-windows/fixtures/clock";
import {
  weeklyEvent,
  slot,
} from "@/__tests__/lib/meeting-windows/fixtures/events";

export function weeklyColumns(
  weekStart,
  resolver = utcResolver,
  event = weeklyEvent,
) {
  return buildColumns({
    groups: normalizeSlotGroups(event),
    view: { weekStart },
    resolver,
  });
}

export function dateColumns(event, page = 0) {
  return buildColumns({ groups: normalizeSlotGroups(event), view: { page } });
}

/**
 * A Los Angeles Sunday with hourly slots between consecutive `boundaries`
 * (n + 1 times give n slots), used for the daylight-saving weeks.
 */

export function laSundayEvent(boundaries) {
  return {
    timezone: LA,
    slotMinutes: 60,
    meetingDurationMinutes: 120,
    slotGroups: [
      {
        key: "weekday:0",
        label: "Sun",
        weekday: 0,
        slots: boundaries
          .slice(0, -1)
          .map((localStart, position) =>
            slot(position, localStart, boundaries[position + 1]),
          ),
      },
    ],
  };
}
