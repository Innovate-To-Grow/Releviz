/**
 * @jest-environment jsdom
 */

import "@testing-library/jest-dom";

import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import {
  resetCalendar,
  renderCalendar,
  columnHeaders,
  cell,
  tabbableCells,
} from "@/__tests__/components/calendar/support/calendar";
import {
  weeklyEvent,
  recommendation,
  results,
} from "@/__tests__/components/calendar/support/calendar-events";

describe("MeetingCalendar", () => {
  beforeEach(resetCalendar);

  test("draws a ranked window only on weeks where it can be picked", async () => {
    // Los Angeles Sunday 01:00–04:00 in half-hour slots. The API only ever
    // suggests Sundays where every boundary of the window exists, so the
    // ranked 01:00–02:00 window must not carry a badge on 2026-03-08, where
    // its 02:00 boundary is the missing hour.
    const dstEvent = {
      ...weeklyEvent,
      timezone: "America/Los_Angeles",
      slotGroups: [
        {
          key: "weekday:0",
          slots: ["01:00", "01:30", "02:00", "02:30", "03:00", "03:30"].map(
            (localStart, index) => ({
              index,
              localStart,
              localEnd: ["01:30", "02:00", "02:30", "03:00", "03:30", "04:00"][
                index
              ],
              startDayOffset: 0,
              endDayOffset: 0,
            }),
          ),
        },
      ],
    };
    const dstRecommendation = {
      ...recommendation,
      slotIndices: [0, 1],
      groupKey: "weekday:0",
      weekday: 0,
      localStart: "01:00",
      localEnd: "02:00",
      suggestedStartsAt: "2026-03-15T08:00:00Z",
      suggestedEndsAt: "2026-03-15T09:00:00Z",
      label: "Sun 01:00–02:00",
    };
    // Sunday 2026-03-08 00:30 in Los Angeles: this week's window is still
    // open, so the calendar starts here rather than on the suggested week.
    renderCalendar({
      event: dstEvent,
      results: { ...results, recommendations: [dstRecommendation] },
      now: Date.parse("2026-03-08T08:30:00Z"),
    });

    expect(columnHeaders()).toEqual(["Sun, Mar 8"]);
    expect(cell(0)).toHaveAttribute("data-state", "dst");
    expect(document.querySelector(".meeting-calendar__block--rank")).toBeNull();
    expect(cell(0).getAttribute("title")).not.toContain(
      "Inside recommended time",
    );
    // Nothing is tabbable-by-rank on this week either: the first startable
    // cell takes the tab stop instead.
    expect(tabbableCells().map((c) => c.dataset.cellIdx)).toEqual(["4"]);

    await userEvent.click(screen.getByRole("button", { name: "Next week" }));
    expect(columnHeaders()).toEqual(["Sun, Mar 15"]);
    const block = document.querySelector(".meeting-calendar__block--rank");
    expect(block).toHaveAttribute("data-rank", "1");
    expect(block.style.getPropertyValue("--rv-cal-row")).toBe("0");
    expect(cell(0)).toHaveAttribute("data-state", "startable");
    expect(cell(0).getAttribute("title")).toContain(
      "Inside recommended time #1.",
    );
    expect(tabbableCells().map((c) => c.dataset.cellIdx)).toEqual(["0"]);
  });
});
