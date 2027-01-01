import { baseEvent } from "@/__tests__/components/results/support/panel";

// Weekly Mon/Wed 09:00–11:00 in half-hour slots (the API shape).

export const weeklyEvent = {
  ...baseEvent,
  mode: "inperson",
  slotGroups: [1, 3].map((weekday, groupIndex) => ({
    key: `weekday:${weekday}`,
    label: weekday === 1 ? "Mon" : "Wed",
    weekday,
    slots: ["09:00", "09:30", "10:00", "10:30"].map((localStart, offset) => ({
      index: groupIndex * 4 + offset,
      localStart,
      localEnd: ["09:30", "10:00", "10:30", "11:00"][offset],
      startDayOffset: 0,
      endDayOffset: 0,
    })),
  })),
};

// The API shape of `weeklyEvent` with `slotCount` and per-slot `blocked`
// flags derived from a `blockedSlots` map ({ groupKey: [rows] }).

export function blockedWeeklyEvent(blockedSlots = {}, overrides = {}) {
  return {
    ...weeklyEvent,
    slotCount: 8,
    blockedSlots,
    slotGroups: weeklyEvent.slotGroups.map((group) => ({
      ...group,
      slots: group.slots.map((slot, row) => ({
        ...slot,
        blocked: (blockedSlots[group.key] || []).includes(row),
      })),
    })),
    ...overrides,
  };
}
