import { groupKind, normalizeSlotGroups } from "@/lib/meetingWindows";
import {
  weeklyEvent,
  morningSlots,
  dateEvent,
} from "@/__tests__/lib/meeting-windows/fixtures/events";

// --- normalizeSlotGroups ----------------------------------------------------

describe("normalizeSlotGroups", () => {
  test("keeps API weekly groups with their local slot times and day offsets", () => {
    const groups = normalizeSlotGroups(weeklyEvent);

    expect(groups.map((group) => group.key)).toEqual([
      "weekday:1",
      "weekday:3",
      "weekday:6",
    ]);
    expect(groups[0]).toMatchObject({
      key: "weekday:1",
      kind: "weekday",
      label: "Mon",
      weekday: 1,
      date: null,
    });
    expect(groups[0].slots[0]).toEqual({
      index: 0,
      localStart: "09:00",
      localEnd: "09:30",
      startDayOffset: 0,
      endDayOffset: 0,
      startsAt: null,
      endsAt: null,
      startOffset: null,
      endOffset: null,
      blocked: false,
    });
    expect(groups[2].slots[1]).toMatchObject({
      index: 9,
      localStart: "23:30",
      localEnd: "00:00",
      startDayOffset: 0,
      endDayOffset: 1,
    });
    expect(groups[2].slots[2]).toMatchObject({
      index: 10,
      startDayOffset: 1,
      endDayOffset: 1,
    });
    expect(groupKind(groups)).toBe("weekday");

    // Weekday and label can be derived from the key alone.
    const [derived] = normalizeSlotGroups({
      slotGroups: [{ key: "weekday:2", slots: morningSlots(0) }],
    });
    expect(derived).toMatchObject({
      kind: "weekday",
      weekday: 2,
      label: "Tue",
    });
  });

  test("keeps API date groups with their instants verbatim", () => {
    const [group] = normalizeSlotGroups(dateEvent);

    expect(group).toMatchObject({
      key: "date:2026-08-20",
      kind: "date",
      label: "2026-08-20",
      weekday: null,
      date: "2026-08-20",
    });
    expect(group.slots).toHaveLength(4);
    expect(group.slots[1]).toEqual({
      index: 1,
      localStart: "09:30",
      localEnd: "10:00",
      startDayOffset: 0,
      endDayOffset: 0,
      startsAt: "2026-08-20T09:30:00+00:00",
      endsAt: "2026-08-20T10:00:00+00:00",
      startOffset: "+00:00",
      endOffset: "+00:00",
      blocked: false,
    });
    expect(groupKind(normalizeSlotGroups(dateEvent))).toBe("date");

    // The date can also come from a "date:" key when the field is missing.
    const [keyed] = normalizeSlotGroups({
      slotGroups: [{ key: "date:2026-08-21", slots: morningSlots(0) }],
    });
    expect(keyed).toMatchObject({
      kind: "date",
      date: "2026-08-21",
      label: "2026-08-21",
    });
  });
});
