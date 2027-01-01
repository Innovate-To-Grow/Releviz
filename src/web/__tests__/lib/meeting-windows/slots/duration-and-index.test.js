import {
  groupKind,
  normalizeSlotGroups,
  slotByIndex,
  windowSlotCount,
} from "@/lib/meetingWindows";
import {
  morningSlots,
  weeklyEvent,
} from "@/__tests__/lib/meeting-windows/fixtures/events";

describe("normalizeSlotGroups", () => {
  test("returns nothing for missing groups and drops unusable ones", () => {
    expect(normalizeSlotGroups(undefined)).toEqual([]);
    expect(normalizeSlotGroups({})).toEqual([]);
    expect(normalizeSlotGroups({ slotGroups: "weekday:1" })).toEqual([]);

    const groups = normalizeSlotGroups({
      slotGroups: [
        null,
        "weekday:1",
        { key: "weekday:1" },
        { key: "weekday:1", slots: [] },
        { key: "weekday:1", slots: [{ index: "0" }, { index: 0 }] },
        { key: "weekday:7", slots: morningSlots(0) },
        { key: "weekday:x", weekday: -1, slots: morningSlots(0) },
        { key: "misc", slots: morningSlots(0) },
        {
          key: "2026-08-20",
          slots: [{ index: 0, startsAt: "not-a-date", endsAt: "nope" }],
        },
        { key: "weekday:4", slots: morningSlots(0) },
      ],
    });

    expect(groups).toHaveLength(1);
    expect(groups[0]).toMatchObject({ key: "weekday:4", weekday: 4 });
    expect(groupKind([])).toBe("date");
  });
});

// --- windowSlotCount / slotByIndex ------------------------------------------

describe("windowSlotCount", () => {
  test("divides the meeting duration into whole slots or reports 0", () => {
    expect(
      windowSlotCount({ meetingDurationMinutes: 60, slotMinutes: 30 }),
    ).toBe(2);
    expect(
      windowSlotCount({ meetingDurationMinutes: 45, slotMinutes: 30 }),
    ).toBe(0);
    expect(
      windowSlotCount({ meetingDurationMinutes: 90, slotMinutes: 15 }),
    ).toBe(6);
    expect(
      windowSlotCount({ meetingDurationMinutes: 30, slotMinutes: 30 }),
    ).toBe(1);
    expect(windowSlotCount({ meetingDurationMinutes: 60 })).toBe(0);
    expect(
      windowSlotCount({ meetingDurationMinutes: 60, slotMinutes: 0 }),
    ).toBe(0);
    expect(windowSlotCount({})).toBe(0);
    expect(windowSlotCount(undefined)).toBe(0);
  });

  test("slotByIndex finds the owning group", () => {
    const groups = normalizeSlotGroups(weeklyEvent);
    const found = slotByIndex(groups, 10);
    expect(found.group.key).toBe("weekday:6");
    expect(found.slot).toMatchObject({ index: 10, startDayOffset: 1 });
    expect(slotByIndex(groups, 99)).toBeNull();
  });
});
