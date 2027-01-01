import { buildColumns, normalizeSlotGroups } from "@/lib/meetingWindows";
import {
  weeklyColumns,
  laSundayEvent,
} from "@/__tests__/lib/meeting-windows/fixtures/columns";
import {
  localeDate,
  utcResolver,
  laResolver,
  LA,
} from "@/__tests__/lib/meeting-windows/fixtures/clock";
import {
  weeklyEvent,
  slot,
} from "@/__tests__/lib/meeting-windows/fixtures/events";

// --- buildColumns -----------------------------------------------------------

describe("buildColumns", () => {
  test("dates weekly groups on the requested week and resolves boundaries in UTC", () => {
    const columns = weeklyColumns("2026-09-13");

    expect(columns.map((column) => column.date)).toEqual([
      "2026-09-14",
      "2026-09-16",
      "2026-09-19",
    ]);
    expect(columns.map((column) => column.headerLabel)).toEqual([
      "Mon",
      "Wed",
      "Sat",
    ]);
    expect(columns[0]).toMatchObject({
      key: "weekday:1:2026-09-14",
      groupKey: "weekday:1",
      groupLabel: "Mon",
      kind: "weekday",
      weekday: 1,
      subLabel: localeDate("2026-09-14", { month: "short", day: "numeric" }),
    });
    expect(columns[0].slots).toHaveLength(4);
    expect(columns[0].boundaries[0]).toEqual({
      startsAt: "2026-09-14T09:00:00.000Z",
      endsAt: "2026-09-14T09:30:00.000Z",
      error: null,
    });
    expect(columns[0].boundaries[3]).toEqual({
      startsAt: "2026-09-14T10:30:00.000Z",
      endsAt: "2026-09-14T11:00:00.000Z",
      error: null,
    });

    // The next week shifts every date by seven days.
    expect(weeklyColumns("2026-09-20").map((column) => column.date)).toEqual([
      "2026-09-21",
      "2026-09-23",
      "2026-09-26",
    ]);
    expect(
      buildColumns({
        groups: normalizeSlotGroups(weeklyEvent),
        view: null,
        resolver: utcResolver,
      }),
    ).toEqual([]);
  });

  test("resolves weekly boundaries through the event timezone and keeps overnight slots in their column", () => {
    const [monday, , saturday] = weeklyColumns("2026-09-13", laResolver, {
      ...weeklyEvent,
      timezone: LA,
    });
    expect(monday.boundaries[0]).toEqual({
      startsAt: "2026-09-14T16:00:00.000Z",
      endsAt: "2026-09-14T16:30:00.000Z",
      error: null,
    });

    // Slots with startDayOffset 1 resolve on the following date but the
    // column itself stays on Saturday.
    expect(saturday.date).toBe("2026-09-19");
    expect(saturday.boundaries[1]).toEqual({
      startsAt: "2026-09-20T06:30:00.000Z",
      endsAt: "2026-09-20T07:00:00.000Z",
      error: null,
    });
    expect(saturday.boundaries[2].startsAt).toBe("2026-09-20T07:00:00.000Z");

    const [utcSaturday] = weeklyColumns("2026-09-13").slice(2);
    expect(utcSaturday.boundaries[2]).toEqual({
      startsAt: "2026-09-20T00:00:00.000Z",
      endsAt: "2026-09-20T00:30:00.000Z",
      error: null,
    });
  });

  test("captures daylight-saving errors per boundary instead of throwing", () => {
    const event = laSundayEvent(["01:00", "02:00", "03:00", "04:00"]);
    const [springForward] = weeklyColumns("2026-03-08", laResolver, event);

    expect(springForward.date).toBe("2026-03-08");
    // 01:00–02:00: the 02:00 end does not exist on the spring-forward day.
    expect(springForward.boundaries[0]).toEqual({
      startsAt: "2026-03-08T09:00:00.000Z",
      endsAt: null,
      error: expect.stringMatching(/does not exist/),
    });
    // 02:00–03:00: the 02:00 start is the missing hour.
    expect(springForward.boundaries[1]).toEqual({
      startsAt: null,
      endsAt: "2026-03-08T10:00:00.000Z",
      error: expect.stringMatching(/does not exist/),
    });
    // 03:00–04:00 is already on daylight time and resolves fully.
    expect(springForward.boundaries[2]).toEqual({
      startsAt: "2026-03-08T10:00:00.000Z",
      endsAt: "2026-03-08T11:00:00.000Z",
      error: null,
    });

    // The same group one week later has no gap.
    const [ordinary] = weeklyColumns("2026-03-15", laResolver, event);
    expect(ordinary.boundaries.map((boundary) => boundary.error)).toEqual([
      null,
      null,
      null,
    ]);
    expect(ordinary.boundaries[0].startsAt).toBe("2026-03-15T08:00:00.000Z");

    // Fall back: 01:30 happens twice on 2026-11-01.
    const [fallBack] = weeklyColumns("2026-11-01", laResolver, {
      ...event,
      slotMinutes: 30,
      meetingDurationMinutes: 60,
      slotGroups: [
        {
          key: "weekday:0",
          label: "Sun",
          weekday: 0,
          slots: [
            slot(0, "01:00", "01:30"),
            slot(1, "01:30", "02:00"),
            slot(2, "02:00", "02:30"),
          ],
        },
      ],
    });
    expect(fallBack.boundaries[1]).toEqual({
      startsAt: null,
      endsAt: "2026-11-01T10:00:00.000Z",
      error: expect.stringMatching(/ambiguous/),
    });
    expect(fallBack.boundaries[2]).toEqual({
      startsAt: "2026-11-01T10:00:00.000Z",
      endsAt: "2026-11-01T10:30:00.000Z",
      error: null,
    });
  });
});
