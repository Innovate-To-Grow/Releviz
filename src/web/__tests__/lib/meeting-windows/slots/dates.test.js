import {
  addDays,
  daysBetween,
  formatDate,
  formatWeekLabel,
  localDateOf,
  weekStartOf,
  weekdayOf,
} from "@/lib/meetingWindows";
import { LA, localeDate } from "@/__tests__/lib/meeting-windows/fixtures/clock";

// --- date helpers -----------------------------------------------------------

describe("date helpers", () => {
  test("use Sunday-first weekdays and stay on calendar dates across boundaries", () => {
    expect(weekdayOf("2026-09-13")).toBe(0);
    expect(weekdayOf("2026-09-14")).toBe(1);
    expect(weekdayOf("2026-09-19")).toBe(6);

    expect(weekStartOf("2026-09-13")).toBe("2026-09-13");
    expect(weekStartOf("2026-09-16")).toBe("2026-09-13");
    expect(weekStartOf("2026-09-19")).toBe("2026-09-13");
    expect(weekStartOf("2026-01-01")).toBe("2025-12-28");

    expect(addDays("2026-08-31", 1)).toBe("2026-09-01");
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDays("2027-01-01", -1)).toBe("2026-12-31");
    expect(addDays("2026-02-28", 1)).toBe("2026-03-01");
    expect(addDays("2028-02-28", 1)).toBe("2028-02-29");
    expect(addDays("2026-09-13", 0)).toBe("2026-09-13");

    expect(daysBetween("2026-08-20", "2026-08-21")).toBe(1);
    expect(daysBetween("2026-08-21", "2026-08-20")).toBe(-1);

    expect(localDateOf("2026-08-21T06:30:00Z", LA)).toBe("2026-08-20");
    expect(localDateOf("2026-08-21T06:30:00Z", "UTC")).toBe("2026-08-21");
  });

  test("formats dates and week ranges for same-month, cross-month and cross-year weeks", () => {
    expect(formatDate("2026-09-14", { month: "short", day: "numeric" })).toBe(
      localeDate("2026-09-14", { month: "short", day: "numeric" }),
    );
    expect(formatDate("2026-09-14", { weekday: "short" })).toBe("Mon");

    const sameMonth = formatWeekLabel("2026-09-13");
    expect(sameMonth).toBe(
      `${localeDate("2026-09-13", { month: "short", day: "numeric" })} – ${localeDate(
        "2026-09-19",
        { day: "numeric" },
      )}, 2026`,
    );
    expect(sameMonth).toMatch(/^Sep 13 – 19, 2026$/);

    const crossMonth = formatWeekLabel("2026-09-27");
    expect(crossMonth).toBe(
      `${localeDate("2026-09-27", { month: "short", day: "numeric" })} – ${localeDate(
        "2026-10-03",
        { month: "short", day: "numeric", year: "numeric" },
      )}`,
    );
    expect(crossMonth).toMatch(/^Sep 27 – Oct 3, 2026$/);

    const crossYear = formatWeekLabel("2026-12-27");
    const full = { month: "short", day: "numeric", year: "numeric" };
    expect(crossYear).toBe(
      `${localeDate("2026-12-27", full)} – ${localeDate("2027-01-02", full)}`,
    );
    expect(crossYear).toMatch(/^Dec 27, 2026 – Jan 2, 2027$/);
  });
});
