/**
 * @jest-environment jsdom
 */

import "@testing-library/jest-dom";

import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import {
  resetCalendar,
  renderCalendar,
  cell,
  columnHeaders,
  tabbableCells,
} from "@/__tests__/components/calendar/support/calendar";
import {
  legacyEvent,
  DATE_NOW,
} from "@/__tests__/components/calendar/support/calendar-events";

describe("MeetingCalendar", () => {
  beforeEach(resetCalendar);

  test("stays pickable without a results snapshot", async () => {
    const { onSelect } = renderCalendar({ results: null });

    expect(
      screen.getByText(
        /Availability shading appears once the first results snapshot is ready/,
      ),
    ).toBeInTheDocument();
    document.querySelectorAll("[data-cell-idx]").forEach((element) => {
      expect(element.style.backgroundColor).toBe("");
      expect(
        element.querySelector(".meeting-calendar__cell-value"),
      ).toHaveTextContent("");
      expect(element).toHaveClass("meeting-calendar__cell--neutral");
    });
    expect(cell(0)).toHaveAttribute(
      "aria-label",
      expect.stringContaining("No availability snapshot yet."),
    );
    expect(document.querySelector(".meeting-calendar__block--rank")).toBeNull();
    expect(screen.queryByText("Available", { exact: true })).toBeNull();
    // Without a recommendation the calendar opens on the week of `now`.
    expect(columnHeaders()).toEqual(["Mon, Sep 7", "Wed, Sep 9"]);
    expect(cell(0)).toHaveAttribute("data-state", "past");

    await userEvent.click(screen.getByRole("button", { name: "Next week" }));

    expect(columnHeaders()).toEqual(["Mon, Sep 14", "Wed, Sep 16"]);
    expect(cell(0)).toHaveAttribute("data-state", "startable");
    // The tab stop falls back to the first startable cell.
    expect(tabbableCells().map((c) => c.dataset.cellIdx)).toEqual(["0"]);

    await userEvent.click(cell(4));

    expect(onSelect).toHaveBeenCalledWith(
      expect.objectContaining({
        channel: "inperson",
        startsAt: "2026-09-16T09:00:00.000Z",
        endsAt: "2026-09-16T10:00:00.000Z",
        slotIndices: [4, 5],
        groupKey: "weekday:3",
        label: "Wed 09:00–10:00",
        metrics: { exact: false, weighted: null, unweighted: null },
      }),
    );
  });

  test("renders legacy date groups and keeps their instants", async () => {
    const { onSelect } = renderCalendar({
      event: legacyEvent,
      results: null,
      now: DATE_NOW,
    });

    expect(columnHeaders()).toEqual(["Thu, Aug 20"]);
    expect(screen.getByRole("grid").getAttribute("aria-label")).toMatch(
      /^Meeting time calendar, Dates 1–1 of 1/,
    );
    expect(document.querySelectorAll("[data-cell-idx]")).toHaveLength(3);
    expect(cell(0)).toHaveAttribute("data-state", "startable");
    expect(cell(2)).toHaveAttribute("data-state", "tail");

    await userEvent.click(cell(0));

    expect(onSelect).toHaveBeenCalledWith(
      expect.objectContaining({
        channel: "inperson",
        startsAt: "2026-08-20T09:00:00Z",
        endsAt: "2026-08-20T10:00:00Z",
        slotIndices: [0, 1],
        groupKey: "2026-08-20",
        source: "calendar",
      }),
    );
  });
});
