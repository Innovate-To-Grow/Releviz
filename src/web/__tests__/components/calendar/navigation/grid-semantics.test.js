/**
 * @jest-environment jsdom
 */

import "@testing-library/jest-dom";

import { screen, within } from "@testing-library/react";
import { selectionFromRecommendation } from "@/lib/meetingWindows";
import {
  resetCalendar,
  renderCalendar,
  cell,
} from "@/__tests__/components/calendar/support/calendar";
import {
  recommendation,
  weeklyEvent,
  NOW,
} from "@/__tests__/components/calendar/support/calendar-events";

describe("MeetingCalendar", () => {
  beforeEach(resetCalendar);

  test("exposes a valid ARIA grid with one tab stop and the overlays outside it", () => {
    const selection = selectionFromRecommendation(recommendation, weeklyEvent, {
      now: NOW,
    });
    renderCalendar({ selection });

    const grid = screen.getByRole("grid");
    const columnCount = Number(grid.getAttribute("aria-colcount"));
    const rowCount = Number(grid.getAttribute("aria-rowcount"));
    expect(columnCount).toBe(3);
    expect(rowCount).toBe(5);

    // grid → row | rowgroup → row → columnheader | rowheader | gridcell.
    [...grid.children].forEach((child) => {
      expect(["row", "rowgroup"]).toContain(child.getAttribute("role"));
    });
    const rows = within(grid).getAllByRole("row");
    expect(rows).toHaveLength(rowCount);
    rows.forEach((row, rowIndex) => {
      expect(row.getAttribute("aria-rowindex")).toBe(String(rowIndex + 1));
      const cells = [...row.children];
      expect(cells).toHaveLength(columnCount);
      cells.forEach((cellElement, columnIndex) => {
        expect(cellElement.getAttribute("aria-colindex")).toBe(
          String(columnIndex + 1),
        );
        const role = cellElement.getAttribute("role");
        if (rowIndex === 0) expect(role).toBe("columnheader");
        else if (columnIndex === 0) expect(role).toBe("rowheader");
        else expect(role).toBe("gridcell");
      });
    });
    // Nothing else inside the grid carries a role (the value spans are
    // plain, aria-hidden text).
    expect(
      grid.querySelectorAll(
        '[role]:not([role="row"]):not([role="rowgroup"]):not([role="columnheader"]):not([role="rowheader"]):not([role="gridcell"])',
      ),
    ).toHaveLength(0);
    expect(within(grid).queryByRole("note")).toBeNull();
    expect(within(grid).queryByRole("alert")).toBeNull();
    expect(within(grid).queryByRole("button")).toBeNull();

    // Decorative blocks never sit inside the grid tree.
    const overlays = document.querySelector(".meeting-calendar__overlays");
    expect(overlays).toHaveAttribute("aria-hidden", "true");
    expect(grid.contains(overlays)).toBe(false);
    expect(overlays.querySelector("[tabindex], button, a")).toBeNull();

    // Roving tabindex: exactly one tab stop, on the selected window.
    const gridcells = within(grid).getAllByRole("gridcell");
    expect(gridcells.filter((c) => c.tabIndex === 0)).toHaveLength(1);
    expect(gridcells.filter((c) => c.tabIndex === 0)[0]).toBe(cell(1));
    gridcells.forEach((c) => {
      if (c.tabIndex !== 0) expect(c.tabIndex).toBe(-1);
    });
    expect(
      gridcells.filter((c) => c.getAttribute("aria-selected") === "true"),
    ).toEqual([cell(1), cell(2)]);
    gridcells.forEach((c) => {
      expect(c.getAttribute("aria-label")).toBeTruthy();
      if (c.dataset.state === "startable") {
        expect(c).not.toHaveAttribute("aria-disabled");
      } else {
        expect(c).toHaveAttribute("aria-disabled", "true");
      }
    });
    expect(
      document
        .querySelector(".meeting-calendar")
        .style.getPropertyValue("--rv-cal-columns"),
    ).toBe("2");
  });

  test("names every toolbar control and keeps the controls full size", () => {
    renderCalendar({ event: { ...weeklyEvent, mode: "mixed" } });

    const toolbar = document.querySelector(".meeting-calendar__toolbar");
    const buttons = within(toolbar).getAllByRole("button");
    expect(
      buttons.map(
        (button) =>
          button.textContent.trim() || button.getAttribute("aria-label"),
      ),
    ).toEqual([
      "In person",
      "Virtual",
      "Weighted",
      "Unweighted",
      "Previous week",
      "Next week",
      "This week",
    ]);
    buttons.forEach((button) => {
      expect(button).toHaveAccessibleName();
      // Default-size Bootstrap buttons are ~40px tall; btn-sm is ~31px.
      expect(button).not.toHaveClass("btn-sm");
    });
    expect(toolbar.querySelector(".btn-group-sm")).toBeNull();
    expect(
      screen.getByRole("button", { name: "Previous week" }),
    ).toHaveAttribute("aria-label", "Previous week");
    expect(screen.getByRole("button", { name: "Next week" })).toHaveAttribute(
      "aria-label",
      "Next week",
    );
    expect(
      document.querySelector(".meeting-calendar__range-label"),
    ).toHaveAttribute("aria-live", "polite");
    expect(
      screen.getByRole("group", { name: "Meeting channel" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("group", { name: "Shading" })).toBeInTheDocument();
    expect(
      screen.getByRole("group", { name: "Calendar range" }),
    ).toBeInTheDocument();

    // The pick buttons live in the ranked rail, never on the calendar, and
    // the calendar adds no heading of its own.
    expect(
      screen.queryByRole("button", { name: /choose this time/i }),
    ).toBeNull();
    expect(screen.queryByRole("button", { name: /selected time/i })).toBeNull();
    expect(screen.queryAllByRole("heading")).toHaveLength(0);
    const legend = screen.getByRole("list", { name: "Calendar legend" });
    within(legend)
      .getAllByRole("listitem")
      .forEach((item) => expect(item.textContent.trim()).not.toBe("Available"));
  });
});
