/**
 * @jest-environment jsdom
 */

import "@/__tests__/components/organizer/support/workspace-mocks";

import "@testing-library/jest-dom";

import { resultsAreCurrent } from "@/__tests__/components/results/support/freshness";
import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { resetServer } from "@/__tests__/components/organizer/support/server";
import {
  mockCalendarWindowFlow,
  calendarEvent,
  calendarCell,
} from "@/__tests__/components/organizer/support/calendar";
import { renderView } from "@/__tests__/components/organizer/support/workspace";

describe("scaled organizer workspace", () => {
  beforeEach(resetServer);

  test("a time chosen under Other times is selected without moving focus or the page", async () => {
    mockCalendarWindowFlow();
    const nowSpy = jest
      .spyOn(Date, "now")
      .mockReturnValue(Date.parse("2026-08-01T00:00:00Z"));
    try {
      renderView(jest.fn(), calendarEvent);
      await resultsAreCurrent();
      const finalize = document.getElementById("organizer-finalize");
      await userEvent.click(finalize.querySelector(":scope > summary"));
      const other = document.getElementById("organizer-other-times");
      await userEvent.click(other.querySelector(":scope > summary"));
      const firstTime = within(
        other.querySelector(".ranked-chips"),
      ).getAllByRole("button")[0];
      await userEvent.click(firstTime);

      expect(finalize).toHaveTextContent("Custom window");
      // The chip turns pressed and keeps focus; the list stays open.
      expect(firstTime).toHaveAttribute("aria-pressed", "true");
      expect(firstTime).toHaveFocus();
      expect(other).toHaveAttribute("open");
      expect(HTMLElement.prototype.scrollIntoView).not.toHaveBeenCalled();
      // The calendar shows the pick too.
      expect(calendarCell(0)).toHaveAttribute("aria-selected", "true");
    } finally {
      nowSpy.mockRestore();
    }
  });

  test("with the calendar pinned, a calendar pick focuses Finalize without a manual scroll", async () => {
    mockCalendarWindowFlow();
    const nowSpy = jest
      .spyOn(Date, "now")
      .mockReturnValue(Date.parse("2026-08-01T00:00:00Z"));
    const originalStyle = window.getComputedStyle;
    // Stylesheets do not load in jsdom: report the pinned calendar sticky.
    const styleSpy = jest
      .spyOn(window, "getComputedStyle")
      .mockImplementation((element, ...rest) => {
        const style = originalStyle(element, ...rest);
        return element.matches?.(".meeting-results--pinned > .meeting-calendar")
          ? { ...style, position: "sticky" }
          : style;
      });
    try {
      renderView(jest.fn(), calendarEvent);
      await resultsAreCurrent();
      const finalize = document.getElementById("organizer-finalize");
      await userEvent.click(finalize.querySelector(":scope > summary"));
      const other = document.getElementById("organizer-other-times");
      await userEvent.click(other.querySelector(":scope > summary"));
      expect(document.querySelector(".meeting-results")).toHaveClass(
        "meeting-results--picking",
      );

      await userEvent.click(calendarCell(1));
      expect(finalize).toHaveTextContent("Custom window");
      // The page's scroll-padding keeps clear of the pinned calendar, so a
      // plain focus does the scrolling.
      expect(screen.getByRole("heading", { name: "Finalize" })).toHaveFocus();
      expect(HTMLElement.prototype.scrollIntoView).not.toHaveBeenCalled();
    } finally {
      styleSpy.mockRestore();
      nowSpy.mockRestore();
    }
  });

  test("a calendar pick brings Finalize into view, honoring reduced motion", async () => {
    window.matchMedia = jest.fn().mockReturnValue({ matches: true });
    mockCalendarWindowFlow();
    const nowSpy = jest
      .spyOn(Date, "now")
      .mockReturnValue(Date.parse("2026-08-01T00:00:00Z"));
    try {
      renderView(jest.fn(), calendarEvent);
      await resultsAreCurrent();
      await userEvent.click(calendarCell(1));

      expect(HTMLElement.prototype.scrollIntoView).toHaveBeenCalledWith({
        behavior: "auto",
        block: "nearest",
      });
      // The pick's own content, not the whole step (the Recommended times
      // above it can make the step taller than the screen).
      expect(HTMLElement.prototype.scrollIntoView.mock.contexts).toContain(
        document.querySelector("#organizer-finalize .finalize-block__body"),
      );
      expect(screen.getByRole("heading", { name: "Finalize" })).toHaveFocus();
    } finally {
      nowSpy.mockRestore();
    }
  });
});
