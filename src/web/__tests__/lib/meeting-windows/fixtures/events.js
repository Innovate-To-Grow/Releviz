import { addDays } from "@/lib/meetingWindows";

// --- fixtures ---------------------------------------------------------------

export function slot(
  index,
  localStart,
  localEnd,
  startDayOffset = 0,
  endDayOffset = 0,
) {
  return { index, localStart, localEnd, startDayOffset, endDayOffset };
}

/** Four half-hour slots 09:00–11:00 starting at `firstIndex`. */

export function morningSlots(firstIndex) {
  return [
    slot(firstIndex, "09:00", "09:30"),
    slot(firstIndex + 1, "09:30", "10:00"),
    slot(firstIndex + 2, "10:00", "10:30"),
    slot(firstIndex + 3, "10:30", "11:00"),
  ];
}

// API shape for a weekly event: Mon and Wed mornings plus a Saturday window
// that crosses midnight (the last two slots start on the following day).

export const weeklyEvent = {
  timezone: "UTC",
  slotMinutes: 30,
  meetingDurationMinutes: 60,
  slotGroups: [
    { key: "weekday:1", label: "Mon", weekday: 1, slots: morningSlots(0) },
    { key: "weekday:3", label: "Wed", weekday: 3, slots: morningSlots(4) },
    {
      key: "weekday:6",
      label: "Sat",
      weekday: 6,
      slots: [
        slot(8, "23:00", "23:30"),
        slot(9, "23:30", "00:00", 0, 1),
        slot(10, "00:00", "00:30", 1, 1),
        slot(11, "00:30", "01:00", 1, 1),
      ],
    },
  ],
};

/** `weeklyEvent` with the API's per-slot `blocked` flag set on the given rows. */

export function blockedWeeklyEvent(blockedRows) {
  return {
    ...weeklyEvent,
    slotGroups: weeklyEvent.slotGroups.map((group) => ({
      ...group,
      slots: group.slots.map((candidate, row) => ({
        ...candidate,
        blocked: (blockedRows[group.key] || []).includes(row),
      })),
    })),
  };
}

/** API shape for one specific date in UTC: four half-hour slots 09:00–11:00. */

function apiDateGroup(date, firstIndex) {
  const times = ["09:00", "09:30", "10:00", "10:30", "11:00"];
  return {
    key: `date:${date}`,
    label: date,
    date,
    slots: times.slice(0, 4).map((localStart, position) => ({
      index: firstIndex + position,
      localStart,
      localEnd: times[position + 1],
      startDayOffset: 0,
      endDayOffset: 0,
      startsAt: `${date}T${localStart}:00+00:00`,
      endsAt: `${date}T${times[position + 1]}:00+00:00`,
      startOffset: "+00:00",
      endOffset: "+00:00",
      fold: 0,
    })),
  };
}

export const dateEvent = {
  timezone: "UTC",
  slotMinutes: 30,
  meetingDurationMinutes: 60,
  slotGroups: [apiDateGroup("2026-08-20", 0)],
};

// Nine consecutive dates 2026-08-20 … 2026-08-28 (two pages of columns).

export const NINE_DATES = Array.from({ length: 9 }, (_, offset) =>
  addDays("2026-08-20", offset),
);

export const nineDateEvent = {
  ...dateEvent,
  slotGroups: NINE_DATES.map((date, position) =>
    apiDateGroup(date, position * 4),
  ),
};

// Older event payloads contain bare date keys and slots with instants only.

export const legacyEvent = {
  timezone: "UTC",
  slotMinutes: 30,
  meetingDurationMinutes: 60,
  slotGroups: [
    {
      key: "2026-08-20",
      slots: [
        {
          index: 0,
          startsAt: "2026-08-20T09:00:00Z",
          endsAt: "2026-08-20T09:30:00Z",
        },
        {
          index: 1,
          startsAt: "2026-08-20T09:30:00Z",
          endsAt: "2026-08-20T10:00:00Z",
        },
      ],
    },
  ],
};
