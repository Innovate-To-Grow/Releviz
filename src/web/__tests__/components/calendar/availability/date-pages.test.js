/**
 * @jest-environment jsdom
 */

import "@testing-library/jest-dom";

import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { selectionFromRecommendation } from "@/lib/meetingWindows";
import {
  resetCalendar,
  renderCalendar,
  cell,
  tabbableCells,
  columnHeaders,
} from "@/__tests__/components/calendar/support/calendar";
import {
  recommendation,
  weeklyEvent,
  NOW,
  dateEvent,
  DATE_NOW,
} from "@/__tests__/components/calendar/support/calendar-events";

describe("MeetingCalendar", () => {
  beforeEach(resetCalendar);

  test("marks the selected window and moves the tab stop to it", () => {
    const selection = selectionFromRecommendation(recommendation, weeklyEvent, {
      now: NOW,
    });
    expect(selection.startsAt).toBe("2026-09-14T09:30:00Z");
    renderCalendar({ selection });

    expect(cell(1)).toHaveAttribute("aria-selected", "true");
    expect(cell(2)).toHaveAttribute("aria-selected", "true");
    expect(cell(0)).not.toHaveAttribute("aria-selected");
    expect(cell(3)).not.toHaveAttribute("aria-selected");
    const selected = document.querySelector(
      ".meeting-calendar__block--selected",
    );
    expect(selected).toHaveTextContent("Selected");
    expect(selected.style.getPropertyValue("--rv-cal-col")).toBe("0");
    expect(selected.style.getPropertyValue("--rv-cal-row")).toBe("1");
    expect(selected.style.getPropertyValue("--rv-cal-span")).toBe("2");
    expect(tabbableCells().map((c) => c.dataset.cellIdx)).toEqual(["1"]);
    expect(screen.getByText("Selected window")).toBeInTheDocument();
  });

  test("pages through specific dates and sends slot instants verbatim", async () => {
    const { onSelect } = renderCalendar({
      event: dateEvent,
      results: null,
      now: DATE_NOW,
    });

    const range = screen.getByRole("group", { name: "Calendar range" });
    const previous = within(range).getByRole("button", {
      name: "Previous dates",
    });
    const next = within(range).getByRole("button", { name: "Next dates" });
    expect(screen.getByRole("grid").getAttribute("aria-label")).toMatch(
      /^Meeting time calendar, Dates 1–7 of 9/,
    );
    expect(columnHeaders()).toEqual([
      "Thu, Aug 20",
      "Fri, Aug 21",
      "Sat, Aug 22",
      "Sun, Aug 23",
      "Mon, Aug 24",
      "Tue, Aug 25",
      "Wed, Aug 26",
    ]);
    expect(previous).toBeDisabled();
    expect(next).toBeEnabled();
    expect(screen.queryByRole("button", { name: "This week" })).toBeNull();

    await userEvent.click(cell(1));
    expect(onSelect).toHaveBeenCalledWith(
      expect.objectContaining({
        channel: "inperson",
        startsAt: "2026-08-20T09:30:00Z",
        endsAt: "2026-08-20T10:30:00Z",
        slotIndices: [1, 2],
        groupKey: "date:2026-08-20",
        label: "2026-08-20 09:30–10:30",
        source: "calendar",
      }),
    );

    await userEvent.click(next);
    expect(screen.getByRole("grid").getAttribute("aria-label")).toMatch(
      /^Meeting time calendar, Dates 8–9 of 9/,
    );
    expect(columnHeaders()).toEqual(["Thu, Aug 27", "Fri, Aug 28"]);
    expect(next).toBeDisabled();
    expect(previous).toBeEnabled();

    await userEvent.click(cell(32));
    expect(onSelect).toHaveBeenLastCalledWith(
      expect.objectContaining({
        startsAt: "2026-08-28T09:00:00Z",
        endsAt: "2026-08-28T10:00:00Z",
        slotIndices: [32, 33],
        groupKey: "date:2026-08-28",
      }),
    );

    await userEvent.click(previous);
    expect(columnHeaders()[0]).toBe("Thu, Aug 20");
    expect(previous).toBeDisabled();
  });
});
