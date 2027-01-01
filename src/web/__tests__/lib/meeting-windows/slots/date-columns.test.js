import {
  COLUMNS_PER_PAGE,
  buildColumns,
  formatRangeLabel,
  formatWeekLabel,
  normalizeSlotGroups,
  pageCount,
} from "@/lib/meetingWindows";
import {
  nineDateEvent,
  weeklyEvent,
  NINE_DATES,
  morningSlots,
} from "@/__tests__/lib/meeting-windows/fixtures/events";
import { localeDate } from "@/__tests__/lib/meeting-windows/fixtures/clock";

describe("buildColumns", () => {
  test("pages specific dates seven at a time with verbatim instants", () => {
    const groups = normalizeSlotGroups(nineDateEvent);
    expect(pageCount(groups)).toBe(2);
    expect(pageCount(normalizeSlotGroups(weeklyEvent))).toBe(1);
    expect(pageCount([])).toBe(1);

    const firstPage = buildColumns({ groups, view: { page: 0 } });
    expect(firstPage).toHaveLength(COLUMNS_PER_PAGE);
    expect(firstPage.map((column) => column.date)).toEqual(
      NINE_DATES.slice(0, 7),
    );
    expect(firstPage[0]).toMatchObject({
      key: "date:2026-08-20",
      groupKey: "date:2026-08-20",
      groupLabel: "2026-08-20",
      kind: "date",
      weekday: 4,
      headerLabel: localeDate("2026-08-20", { weekday: "short" }),
      subLabel: localeDate("2026-08-20", { month: "short", day: "numeric" }),
    });
    expect(firstPage[0].headerLabel).toBe("Thu");
    expect(firstPage[0].boundaries[1]).toEqual({
      startsAt: "2026-08-20T09:30:00+00:00",
      endsAt: "2026-08-20T10:00:00+00:00",
      error: null,
    });

    const secondPage = buildColumns({ groups, view: { page: 1 } });
    expect(secondPage.map((column) => column.date)).toEqual([
      "2026-08-27",
      "2026-08-28",
    ]);
    expect(secondPage[1].slots.map((entry) => entry.index)).toEqual([
      32, 33, 34, 35,
    ]);
    expect(buildColumns({ groups, view: { page: 2 } })).toEqual([]);
    expect(buildColumns({ groups, view: undefined })).toHaveLength(7);

    // A date slot without instants cannot be picked.
    const [unresolved] = buildColumns({
      groups: normalizeSlotGroups({
        slotGroups: [{ key: "date:2026-08-20", slots: morningSlots(0) }],
      }),
      view: { page: 0 },
    });
    expect(unresolved.boundaries[0]).toEqual({
      startsAt: null,
      endsAt: null,
      error: "This slot has no resolved start or end time.",
    });
  });

  test("labels the visible range for weeks and date pages", () => {
    const weekly = normalizeSlotGroups(weeklyEvent);
    expect(
      formatRangeLabel({
        kind: "weekday",
        view: { weekStart: "2026-09-13" },
        groups: weekly,
        columns: [],
      }),
    ).toBe(formatWeekLabel("2026-09-13"));
    expect(
      formatRangeLabel({
        kind: "weekday",
        view: null,
        groups: weekly,
        columns: [],
      }),
    ).toBe("");

    const dates = normalizeSlotGroups(nineDateEvent);
    const firstPage = buildColumns({ groups: dates, view: { page: 0 } });
    expect(
      formatRangeLabel({
        kind: "date",
        view: { page: 0 },
        groups: dates,
        columns: firstPage,
      }),
    ).toBe(
      `Dates 1–7 of 9 · ${localeDate("2026-08-20", { month: "short", day: "numeric" })} – ${localeDate(
        "2026-08-26",
        { month: "short", day: "numeric", year: "numeric" },
      )}`,
    );
    expect(
      formatRangeLabel({
        kind: "date",
        view: { page: 1 },
        groups: dates,
        columns: buildColumns({ groups: dates, view: { page: 1 } }),
      }),
    ).toMatch(/^Dates 8–9 of 9 · /);
    expect(
      formatRangeLabel({
        kind: "date",
        view: { page: 0 },
        groups: [],
        columns: [],
      }),
    ).toBe("");
  });
});
