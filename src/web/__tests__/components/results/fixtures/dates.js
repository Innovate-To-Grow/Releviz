import { baseEvent } from "@/__tests__/components/results/support/panel";

// Four 30-minute slots on one date, with a ranked 09:30 window: a calendar
// whose overlays can be checked against the painting mode.

export const datedEvent = {
  ...baseEvent,
  mode: "inperson",
  slotCount: 4,
  slotGroups: [
    {
      key: "date:2026-08-20",
      label: "2026-08-20",
      date: "2026-08-20",
      slots: [
        ["09:00", "09:30"],
        ["09:30", "10:00"],
        ["10:00", "10:30"],
        ["10:30", "11:00"],
      ].map(([localStart, localEnd], index) => ({
        index,
        localStart,
        localEnd,
        startDayOffset: 0,
        endDayOffset: 0,
        startsAt: `2026-08-20T${localStart}:00Z`,
        endsAt: `2026-08-20T${localEnd}:00Z`,
      })),
    },
  ],
};

export const datedRanked = {
  rank: 1,
  channel: "inperson",
  groupKey: "date:2026-08-20",
  slotIndices: [1, 2],
  suggestedStartsAt: "2026-08-20T09:30:00Z",
  suggestedEndsAt: "2026-08-20T10:30:00Z",
  label: "Thu 09:30–10:30",
  weightedAvailability: 0.9,
  unweightedAvailability: 0.8,
  fullyAvailableParticipantTotal: 3,
};

export const datedRunnerUp = {
  rank: 2,
  channel: "inperson",
  groupKey: "date:2026-08-20",
  slotIndices: [0, 1],
  suggestedStartsAt: "2026-08-20T09:00:00Z",
  suggestedEndsAt: "2026-08-20T10:00:00Z",
  label: "Thu 09:00–10:00",
  weightedAvailability: 0.5,
  unweightedAvailability: 0.4,
  fullyAvailableParticipantTotal: 1,
};

export const DATED_NOW = Date.parse("2026-08-01T00:00:00Z");

// Nine dates (two calendar pages) of four half-hour slots each.

const NINE_DATES = Array.from(
  { length: 9 },
  (_, offset) => `2026-08-${String(20 + offset).padStart(2, "0")}`,
);

export const nineDateEvent = {
  ...datedEvent,
  slotCount: 36,
  slotGroups: NINE_DATES.map((date, position) => ({
    key: `date:${date}`,
    label: date,
    date,
    slots: [
      ["09:00", "09:30"],
      ["09:30", "10:00"],
      ["10:00", "10:30"],
      ["10:30", "11:00"],
    ].map(([localStart, localEnd], row) => ({
      index: position * 4 + row,
      localStart,
      localEnd,
      startDayOffset: 0,
      endDayOffset: 0,
      startsAt: `${date}T${localStart}:00Z`,
      endsAt: `${date}T${localEnd}:00Z`,
    })),
  })),
};
