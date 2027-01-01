// Thursday 10 September 2026: the week of Sep 6 – 12.

export const NOW = Date.parse("2026-09-10T00:00:00Z");

// Before the specific-date fixture (Aug 20 – 28, 2026) so its cells are pickable.

export const DATE_NOW = Date.parse("2026-08-01T00:00:00Z");

export const HALF_HOURS = ["09:00", "09:30", "10:00", "10:30", "11:00"];

export function weekdaySlots(firstIndex) {
  return HALF_HOURS.slice(0, 4).map((localStart, offset) => ({
    index: firstIndex + offset,
    localStart,
    localEnd: HALF_HOURS[offset + 1],
    startDayOffset: 0,
    endDayOffset: 0,
  }));
}

export const weeklyEvent = {
  code: "WEEKLY1",
  mode: "inperson",
  timezone: "UTC",
  slotMinutes: 30,
  meetingDurationMinutes: 60,
  slotGroups: [
    { key: "weekday:1", slots: weekdaySlots(0) },
    { key: "weekday:3", slots: weekdaySlots(4) },
  ],
};

export const recommendation = {
  rank: 1,
  channel: "inperson",
  slotIndices: [1, 2],
  groupKey: "weekday:1",
  weekday: 1,
  localStart: "09:30",
  localEnd: "10:30",
  startDayOffset: 0,
  endDayOffset: 0,
  suggestedStartsAt: "2026-09-14T09:30:00Z",
  suggestedEndsAt: "2026-09-14T10:30:00Z",
  label: "Mon 09:30–10:30",
  weightedAvailability: 0.83,
  unweightedAvailability: 0.8,
  fullyAvailableParticipantTotal: 9,
};

export const results = {
  countedResponseTotal: 12,
  channels: {
    inperson: {
      weighted: [0.5, 0.83, 0.9, 0.4, 0.6, 0.7, 0.2, 0.1],
      unweighted: [0.45, 0.8, 0.85, 0.35, 0.55, 0.65, 0.15, 0.05],
    },
  },
  recommendations: [recommendation],
};

export function dateGroup(date, firstIndex) {
  return {
    key: `date:${date}`,
    date,
    slots: HALF_HOURS.slice(0, 4).map((localStart, offset) => ({
      index: firstIndex + offset,
      localStart,
      localEnd: HALF_HOURS[offset + 1],
      startDayOffset: 0,
      endDayOffset: 0,
      startsAt: `${date}T${localStart}:00Z`,
      endsAt: `${date}T${HALF_HOURS[offset + 1]}:00Z`,
    })),
  };
}

export const dateEvent = {
  code: "DATES9",
  mode: "inperson",
  timezone: "UTC",
  slotMinutes: 30,
  meetingDurationMinutes: 60,
  slotGroups: Array.from({ length: 9 }, (_, day) =>
    dateGroup(`2026-08-${20 + day}`, day * 4),
  ),
};

export const legacyEvent = {
  code: "LEGACY1",
  mode: "inperson",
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
        {
          index: 2,
          startsAt: "2026-08-20T10:00:00Z",
          endsAt: "2026-08-20T10:30:00Z",
        },
      ],
    },
  ],
};
