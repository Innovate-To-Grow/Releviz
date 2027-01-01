import { normalizeSlotGroups } from "@/lib/meetingWindows";
import {
  legacyEvent,
  blockedWeeklyEvent,
  slot,
} from "@/__tests__/lib/meeting-windows/fixtures/events";
import { LA } from "@/__tests__/lib/meeting-windows/fixtures/clock";

describe("normalizeSlotGroups", () => {
  test("derives local times and the date for the legacy instant-only fixture", () => {
    const [group] = normalizeSlotGroups(legacyEvent);

    expect(group).toMatchObject({
      key: "2026-08-20",
      kind: "date",
      date: "2026-08-20",
      label: "2026-08-20",
    });
    expect(group.slots[0]).toEqual({
      index: 0,
      localStart: "09:00",
      localEnd: "09:30",
      startDayOffset: 0,
      endDayOffset: 0,
      startsAt: "2026-08-20T09:00:00Z",
      endsAt: "2026-08-20T09:30:00Z",
      startOffset: null,
      endOffset: null,
      blocked: false,
    });
    expect(group.slots[1]).toMatchObject({
      localStart: "09:30",
      localEnd: "10:00",
    });

    // Local times follow the event timezone, including a midnight crossing.
    const [pacific] = normalizeSlotGroups({
      timezone: LA,
      slotGroups: [
        {
          key: "2026-08-20",
          slots: [
            {
              index: 0,
              startsAt: "2026-08-21T06:30:00Z",
              endsAt: "2026-08-21T07:00:00Z",
            },
          ],
        },
      ],
    });
    expect(pacific.date).toBe("2026-08-20");
    expect(pacific.slots[0]).toMatchObject({
      localStart: "23:30",
      localEnd: "00:00",
      startDayOffset: 0,
      endDayOffset: 1,
    });
  });

  test("carries the organizer's blocked flag on every slot", () => {
    const [monday, wednesday] = normalizeSlotGroups(
      blockedWeeklyEvent({ "weekday:1": [1, 2] }),
    );

    expect(monday.slots.map((candidate) => candidate.blocked)).toEqual([
      false,
      true,
      true,
      false,
    ]);
    expect(wednesday.slots.every((candidate) => !candidate.blocked)).toBe(true);

    // Truthy API values are coerced, and the flag survives the legacy
    // instant-only fixture too.
    const [coerced] = normalizeSlotGroups({
      slotGroups: [
        {
          key: "weekday:1",
          slots: [
            { ...slot(0, "09:00", "09:30"), blocked: 1 },
            { ...slot(1, "09:30", "10:00"), blocked: null },
          ],
        },
      ],
    });
    expect(coerced.slots.map((candidate) => candidate.blocked)).toEqual([
      true,
      false,
    ]);
    const [legacy] = normalizeSlotGroups({
      ...legacyEvent,
      slotGroups: [
        {
          ...legacyEvent.slotGroups[0],
          slots: legacyEvent.slotGroups[0].slots.map((candidate, position) => ({
            ...candidate,
            blocked: position === 1,
          })),
        },
      ],
    });
    expect(legacy.slots.map((candidate) => candidate.blocked)).toEqual([
      false,
      true,
    ]);
  });
});
