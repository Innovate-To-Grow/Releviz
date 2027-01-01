import {
  cellMetrics,
  formatDateLabel,
  formatWindowLabel,
  windowMetrics,
} from "@/lib/meetingWindows";
import { perSlotResults } from "@/__tests__/lib/meeting-windows/fixtures/recommendations";
import {
  weeklyColumns,
  dateColumns,
} from "@/__tests__/lib/meeting-windows/fixtures/columns";
import { dateEvent } from "@/__tests__/lib/meeting-windows/fixtures/events";
import {
  localeDateTime,
  DATE_LABEL_OPTIONS,
  LA,
} from "@/__tests__/lib/meeting-windows/fixtures/clock";

// --- metrics ----------------------------------------------------------------

describe("cellMetrics and windowMetrics", () => {
  test("reads per-slot shares and takes the window minimum", () => {
    expect(cellMetrics(perSlotResults, "inperson", 1)).toEqual({
      weighted: 0.8,
      unweighted: 0.6,
    });
    expect(cellMetrics(perSlotResults, "inperson", 3)).toEqual({
      weighted: 0.5,
      unweighted: null,
    });
    expect(windowMetrics(perSlotResults, "inperson", [0, 1, 2])).toEqual({
      weighted: 0.7,
      unweighted: 0.4,
    });
    expect(windowMetrics(perSlotResults, "inperson", [2, 3])).toEqual({
      weighted: 0.5,
      unweighted: 0.4,
    });
  });

  test("returns nulls when results, the channel or the slot are missing", () => {
    expect(cellMetrics(null, "inperson", 0)).toEqual({
      weighted: null,
      unweighted: null,
    });
    expect(cellMetrics(perSlotResults, "virtual", 0)).toEqual({
      weighted: null,
      unweighted: null,
    });
    expect(cellMetrics(perSlotResults, "inperson", 9)).toEqual({
      weighted: null,
      unweighted: null,
    });
    expect(
      cellMetrics(
        { channels: { inperson: { weighted: ["n/a"] } } },
        "inperson",
        0,
      ),
    ).toEqual({ weighted: null, unweighted: null });
    expect(windowMetrics(undefined, "inperson", [0, 1])).toEqual({
      weighted: null,
      unweighted: null,
    });
    expect(windowMetrics(perSlotResults, "inperson", [])).toEqual({
      weighted: null,
      unweighted: null,
    });
    expect(windowMetrics(perSlotResults, "inperson", null)).toEqual({
      weighted: null,
      unweighted: null,
    });
  });
});

// --- labels -----------------------------------------------------------------

describe("formatWindowLabel and formatDateLabel", () => {
  test("produces API-style window labels with +1d suffixes", () => {
    const [monday, , saturday] = weeklyColumns("2026-09-13");
    expect(formatWindowLabel(monday, monday.slots.slice(0, 2))).toBe(
      "Mon 09:00–10:00",
    );
    expect(formatWindowLabel(monday, monday.slots.slice(3, 4))).toBe(
      "Mon 10:30–11:00",
    );
    expect(formatWindowLabel(saturday, saturday.slots.slice(1, 3))).toBe(
      "Sat 23:30–00:30 +1d",
    );
    expect(formatWindowLabel(saturday, saturday.slots.slice(2, 4))).toBe(
      "Sat 00:00 +1d–01:00 +1d",
    );
    expect(formatWindowLabel(saturday, [])).toBe("Sat");
    expect(formatWindowLabel(saturday, undefined)).toBe("Sat");

    const [thursday] = dateColumns(dateEvent);
    expect(formatWindowLabel(thursday, thursday.slots.slice(1, 3))).toBe(
      "2026-08-20 09:30–10:30",
    );
  });

  test("formats the date of an instant in the event timezone", () => {
    expect(formatDateLabel("2026-08-20T09:00:00Z", "UTC")).toBe(
      localeDateTime("2026-08-20T09:00:00Z", "UTC", DATE_LABEL_OPTIONS),
    );
    expect(formatDateLabel("2026-08-20T09:00:00Z", "UTC")).toMatch(
      /^Thu, Aug 20, 2026$/,
    );
    // 06:30Z on the 21st is still the evening of the 20th in Los Angeles.
    expect(formatDateLabel("2026-08-21T06:30:00Z", LA)).toMatch(
      /^Thu, Aug 20, 2026$/,
    );
    expect(formatDateLabel("garbage", "UTC")).toBe("Not set");
  });
});
