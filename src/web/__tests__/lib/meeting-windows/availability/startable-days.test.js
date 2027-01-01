import { normalizeSlotGroups, startableDays } from "@/lib/meetingWindows";
import { utcResolver } from "@/__tests__/lib/meeting-windows/fixtures/clock";
import {
  weeklyEvent,
  blockedWeeklyEvent,
  nineDateEvent,
} from "@/__tests__/lib/meeting-windows/fixtures/events";

// --- blocks -----------------------------------------------------------------

describe("startableDays", () => {
  const days = (event, options) =>
    startableDays({
      groups: normalizeSlotGroups(event),
      k: 2,
      resolver: utcResolver,
      ...options,
    }).map((day) => [day.column.key, day.rows]);

  test("lists each enabled weekday over the coming weeks, from today on", () => {
    // Wednesday 09:45: Monday has passed, and on Wednesday only 10:00 can
    // still start an hour (10:30 would run past the column's end).
    expect(
      days(weeklyEvent, {
        now: Date.parse("2026-09-16T09:45:00Z"),
        today: "2026-09-16",
        weeks: 2,
      }),
    ).toEqual([
      ["weekday:3:2026-09-16", [2]],
      ["weekday:6:2026-09-19", [0, 1, 2]],
      ["weekday:1:2026-09-21", [0, 1, 2]],
      ["weekday:3:2026-09-23", [0, 1, 2]],
      ["weekday:6:2026-09-26", [0, 1, 2]],
      // Two weeks from Wednesday reach into the Monday after.
      ["weekday:1:2026-09-28", [0, 1, 2]],
    ]);
    // Four weeks from today by default: on a Saturday that runs to the
    // Wednesday four weeks on, not to the end of the fourth calendar week.
    const fromSaturday = days(weeklyEvent, {
      now: Date.parse("2026-09-19T12:00:00Z"),
      today: "2026-09-19",
    });
    expect(fromSaturday).toHaveLength(12);
    expect(fromSaturday[0][0]).toBe("weekday:6:2026-09-19");
    expect(fromSaturday[11][0]).toBe("weekday:3:2026-10-14");
    // Yesterday's column counts too: Saturday's after-midnight slots are
    // still ahead early on Sunday.
    expect(
      days(weeklyEvent, {
        now: Date.parse("2026-09-13T00:00:00Z"),
        today: "2026-09-13",
      })[0],
    ).toEqual(["weekday:6:2026-09-12", [2]]);
    expect(days(weeklyEvent, { now: 0, today: null })).toEqual([]);
  });

  test("skips blocked windows and covers every page of dates", () => {
    const blocked = blockedWeeklyEvent({ "weekday:1": [1] });
    expect(
      days(blocked, {
        now: Date.parse("2026-09-13T00:00:00Z"),
        today: "2026-09-13",
        weeks: 1,
      }).find(([key]) => key.startsWith("weekday:1:")),
    ).toEqual(["weekday:1:2026-09-14", [2]]);

    const allDates = days(nineDateEvent, {
      now: Date.parse("2026-08-01T00:00:00Z"),
    });
    expect(allDates).toHaveLength(9);
    expect(allDates[8]).toEqual(["date:2026-08-28", [0, 1, 2]]);
    expect(
      days(nineDateEvent, { now: Date.parse("2026-08-28T09:15:00Z") }),
    ).toEqual([["date:2026-08-28", [1, 2]]]);
    // A duration that does not fit the slots starts nowhere.
    expect(
      startableDays({
        groups: normalizeSlotGroups(nineDateEvent),
        k: 0,
        now: 0,
        resolver: utcResolver,
      }),
    ).toEqual([]);
  });
});
