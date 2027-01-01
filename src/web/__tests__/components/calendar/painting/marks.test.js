/**
 * @jest-environment jsdom
 */

import "@testing-library/jest-dom";

import { screen, within } from "@testing-library/react";
import { selectionFromRecommendation } from "@/lib/meetingWindows";
import {
  resetCalendar,
  cell,
  tabbableCells,
} from "@/__tests__/components/calendar/support/calendar";
import {
  resetPaintSurface,
  restorePaintSurface,
  renderPainting,
  gridElement,
} from "@/__tests__/components/calendar/support/paint-surface";
import {
  recommendation,
  weeklyEvent,
  NOW,
  dateEvent,
  DATE_NOW,
} from "@/__tests__/components/calendar/support/calendar-events";

describe("MeetingCalendar", () => {
  beforeEach(resetCalendar);

  describe("blocked-times painting", () => {
    beforeEach(resetPaintSurface);

    afterEach(restorePaintSurface);

    test("paints every cell from the marks and hides the picker chrome", () => {
      const selection = selectionFromRecommendation(
        recommendation,
        weeklyEvent,
        { now: NOW },
      );
      renderPainting({
        showRankedWindows: true,
        selection,
        event: {
          ...weeklyEvent,
          finalMeeting: {
            startsAt: "2026-09-14T09:30:00Z",
            endsAt: "2026-09-14T10:30:00Z",
            channel: "inperson",
            active: true,
          },
        },
      });

      // Every slot cell is a paint target; the marks say which are blocked.
      expect(document.querySelectorAll("[data-cell-idx]")).toHaveLength(8);
      expect(document.querySelectorAll("[data-blocked-paint]")).toHaveLength(8);
      expect(cell(0)).toHaveAttribute("data-blocked-paint", "true");
      expect(cell(0)).toHaveAttribute("aria-selected", "true");
      expect(cell(0)).toHaveAttribute(
        "aria-label",
        "Mon (every week), 9:00 AM – 9:30 AM, blocked",
      );
      expect(cell(0)).toHaveAttribute(
        "title",
        "Mon (every week), 9:00 AM – 9:30 AM, blocked",
      );
      expect(
        cell(0).querySelector(".meeting-calendar__cell-value"),
      ).toHaveTextContent("✕");
      expect(cell(1)).toHaveAttribute("data-blocked-paint", "false");
      expect(cell(1)).toHaveAttribute("aria-selected", "false");
      expect(cell(1)).toHaveAttribute(
        "aria-label",
        "Mon (every week), 9:30 AM – 10:00 AM, open",
      );
      expect(
        cell(1).querySelector(".meeting-calendar__cell-value"),
      ).toHaveTextContent("");
      // No pick state, tone or figure survives on the paint surface.
      for (const index of [0, 1, 2, 3, 4, 5, 6, 7]) {
        expect(cell(index)).toHaveClass("meeting-calendar__cell--paint");
        expect(cell(index)).not.toHaveAttribute("data-state");
        expect(cell(index)).not.toHaveAttribute("data-level");
        expect(cell(index)).not.toHaveAttribute("data-blocked-slot");
        expect(cell(index)).not.toHaveAttribute("aria-disabled");
        expect(cell(index)).not.toHaveAttribute("aria-readonly");
        expect(cell(index).style.backgroundColor).toBe("");
      }
      // The overlays (ranked, selected, confirmed, preview) are all off.
      expect(
        document.querySelectorAll(".meeting-calendar__block"),
      ).toHaveLength(0);
      // The legend, the toolbar and the notes speak painting.
      const legend = screen.getByRole("list", { name: "Calendar legend" });
      expect(within(legend).getAllByRole("listitem")).toHaveLength(2);
      expect(legend).toHaveTextContent("Blocked");
      expect(legend).toHaveTextContent("Open");
      expect(screen.queryByText("Recommended time")).not.toBeInTheDocument();
      expect(screen.queryByText("Selected window")).not.toBeInTheDocument();
      expect(
        screen.queryByRole("group", { name: "Shading" }),
      ).not.toBeInTheDocument();
      expect(screen.getByText("Marking blocked times")).toBeInTheDocument();
      expect(
        screen.getByText("Blocked times repeat every week."),
      ).toBeInTheDocument();
      expect(
        screen.queryByText(/Availability shading appears/),
      ).not.toBeInTheDocument();
      // The grid names its mode, is multi-selectable, and describes the
      // keys; the root flags the mode for styling.
      const grid = gridElement();
      expect(grid).toHaveAccessibleName(
        "Meeting time calendar, Sep 13 – 19, 2026, marking blocked times",
      );
      expect(grid).toHaveAttribute("aria-multiselectable", "true");
      expect(grid).not.toHaveAttribute("aria-readonly");
      const help = document.getElementById(
        grid.getAttribute("aria-describedby"),
      );
      expect(help).toHaveTextContent(
        "Press Enter or Space to mark the focused time with the selected brush. Drag with a pointer to paint several times. A mark applies to that weekday every week.",
      );
      expect(help).toHaveClass("visually-hidden");
      const root = document.querySelector(".meeting-calendar");
      expect(root).toHaveClass("meeting-calendar--painting");
      expect(root).toHaveAttribute("data-mode", "blocked-editing");
      // One tab stop, the first cell (no best window to prefer).
      expect(tabbableCells().map((c) => c.dataset.cellIdx)).toEqual(["0"]);
    });

    test("names dated cells by their date and skips the weekly note", () => {
      renderPainting({
        event: dateEvent,
        results: null,
        now: DATE_NOW,
        paintMarks: Array.from({ length: 36 }, () => 0),
      });

      expect(cell(0)).toHaveAttribute(
        "aria-label",
        "Thu, Aug 20, 9:00 AM – 9:30 AM, open",
      );
      expect(cell(0).getAttribute("aria-label")).not.toContain("every week");
      expect(
        screen.queryByText("Blocked times repeat every week."),
      ).not.toBeInTheDocument();
      const help = document.getElementById(
        gridElement().getAttribute("aria-describedby"),
      );
      expect(help).not.toHaveTextContent("every week");
    });
  });
});
