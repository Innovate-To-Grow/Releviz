/**
 * @jest-environment jsdom
 */

import "@testing-library/jest-dom";

import { act, fireEvent, screen } from "@testing-library/react";
import {
  resetCalendar,
  renderCalendar,
  cell,
  columnHeaders,
  tabbableCells,
} from "@/__tests__/components/calendar/support/calendar";
import {
  dateEvent,
  DATE_NOW,
  HALF_HOURS,
  dateGroup,
} from "@/__tests__/components/calendar/support/calendar-events";

describe("MeetingCalendar", () => {
  beforeEach(resetCalendar);

  test("keeps keyboard focus inside the grid when paging through specific dates", () => {
    renderCalendar({ event: dateEvent, results: null, now: DATE_NOW });

    act(() => cell(0).focus());
    expect(document.activeElement).toBe(cell(0));

    fireEvent.keyDown(cell(0), { key: "PageDown" });

    expect(columnHeaders()).toEqual(["Thu, Aug 27", "Fri, Aug 28"]);
    // The page-1 cells unmounted; focus moved to the new page's tab stop
    // rather than falling back to the document body.
    expect(cell(0)).toBeNull();
    expect(document.activeElement).toBe(cell(28));
    expect(tabbableCells().map((c) => c.dataset.cellIdx)).toEqual(["28"]);

    fireEvent.keyDown(cell(28), { key: "PageUp" });
    expect(columnHeaders()[0]).toBe("Thu, Aug 20");
    expect(document.activeElement).toBe(cell(0));
    expect(tabbableCells().map((c) => c.dataset.cellIdx)).toEqual(["0"]);

    // Already on the first page: PageUp is a no-op that keeps focus put.
    fireEvent.keyDown(cell(0), { key: "PageUp" });
    expect(columnHeaders()[0]).toBe("Thu, Aug 20");
    expect(document.activeElement).toBe(cell(0));
  });

  test("arrow keys skip the empty cells of ragged date columns", () => {
    const short = {
      key: "date:2026-08-21",
      date: "2026-08-21",
      slots: HALF_HOURS.slice(0, 2).map((localStart, offset) => ({
        index: 10 + offset,
        localStart,
        localEnd: HALF_HOURS[offset + 1],
        startDayOffset: 0,
        endDayOffset: 0,
        startsAt: `2026-08-21T${localStart}:00Z`,
        endsAt: `2026-08-21T${HALF_HOURS[offset + 1]}:00Z`,
      })),
    };
    renderCalendar({
      event: {
        ...dateEvent,
        slotGroups: [
          dateGroup("2026-08-20", 0),
          short,
          dateGroup("2026-08-22", 20),
        ],
      },
      results: null,
      now: DATE_NOW,
    });

    const grid = screen.getByRole("grid");
    expect(
      grid.querySelectorAll(".meeting-calendar__cell--empty"),
    ).toHaveLength(2);
    grid.querySelectorAll(".meeting-calendar__cell--empty").forEach((empty) => {
      expect(empty).toHaveAttribute("role", "gridcell");
      expect(empty).toHaveAttribute("aria-disabled", "true");
      expect(empty).toHaveAccessibleName("Fri, no slot at this time");
      expect(empty).not.toHaveAttribute("tabindex");
    });

    act(() => cell(2).focus());
    // Row 3 has no Friday slot: ArrowRight lands on Saturday directly.
    fireEvent.keyDown(cell(2), { key: "ArrowRight" });
    expect(document.activeElement).toBe(cell(22));
    fireEvent.keyDown(cell(22), { key: "ArrowLeft" });
    expect(document.activeElement).toBe(cell(2));
    fireEvent.keyDown(cell(2), { key: "ArrowUp" });
    expect(document.activeElement).toBe(cell(1));
    fireEvent.keyDown(cell(1), { key: "ArrowRight" });
    expect(document.activeElement).toBe(cell(11));
    // Bottom of the short column: ArrowDown has nowhere to go.
    fireEvent.keyDown(cell(11), { key: "ArrowDown" });
    expect(document.activeElement).toBe(cell(11));
    expect(tabbableCells()).toHaveLength(1);
  });
});
