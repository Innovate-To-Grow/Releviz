/**
 * @jest-environment jsdom
 */

import "@/__tests__/components/results/support/api-mocks";

import "@testing-library/jest-dom";

import { resultsAreCurrent } from "@/__tests__/components/results/support/freshness";
import { act, fireEvent, render, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { resetPanel } from "@/__tests__/components/results/support/panel";
import {
  DATED_NOW,
  datedEvent,
} from "@/__tests__/components/results/fixtures/dates";
import {
  mockDatedSnapshot,
  PickingTimeTable,
  openOtherTimes,
} from "@/__tests__/components/results/fixtures/other-times";
import { timeTableProps } from "@/__tests__/components/results/fixtures/time-table";

beforeEach(resetPanel);

test("the pinned calendar follows the lists: pinned, pushed out by their end, let go, and focus kept clear", async () => {
  const nowSpy = jest.spyOn(Date, "now").mockReturnValue(DATED_NOW);
  const observers = [];
  const originalObserver = global.ResizeObserver;
  global.ResizeObserver = class {
    constructor(callback) {
      this.callback = callback;
      observers.push(this);
    }

    observe(element) {
      this.element = element;
    }

    disconnect() {
      this.disconnected = true;
    }
  };
  const originalScroll = HTMLElement.prototype.scrollIntoView;
  HTMLElement.prototype.scrollIntoView = jest.fn();
  const box = (top, height) => ({
    top,
    bottom: top + height,
    height,
    left: 0,
    right: 800,
    width: 800,
  });
  try {
    mockDatedSnapshot();
    render(<PickingTimeTable {...timeTableProps(datedEvent)} />);
    await resultsAreCurrent(7);
    const root = document.documentElement;
    const results = document.querySelector(".meeting-results");
    const calendar = results.querySelector(":scope > .meeting-calendar");
    let calendarHeight = 400;
    calendar.getBoundingClientRect = () => box(60, calendarHeight);
    const other = document.getElementById("organizer-other-times");
    let listsBottom = 900;
    other.getBoundingClientRect = () => box(listsBottom - 300, 300);
    const summary = other.querySelector(":scope > summary");
    // Where the summary ends up as the calendar pins: under it.
    summary.getBoundingClientRect = () => box(300, 50);

    await openOtherTimes();
    await waitFor(() =>
      expect(root.style.getPropertyValue("--rv-pinned-calendar-h")).toBe(
        "400px",
      ),
    );
    expect(results).toHaveClass("meeting-results--pinned");
    expect(calendar.style.getPropertyValue("--rv-pinned-top")).toBe("60px");
    expect(observers[0].element).toBe(calendar);
    // The summary that opened the list was covered: brought out, once.
    expect(HTMLElement.prototype.scrollIntoView.mock.contexts).toEqual([
      summary,
    ]);
    expect(HTMLElement.prototype.scrollIntoView).toHaveBeenCalledWith({
      block: "nearest",
    });

    // Scrolling on, the end of the lists pushes the calendar up...
    listsBottom = 300;
    fireEvent.scroll(window);
    await waitFor(() =>
      expect(calendar.style.getPropertyValue("--rv-pinned-top")).toBe("-100px"),
    );
    expect(results).toHaveClass("meeting-results--pinned");
    // ...and once the lists are wholly above, it lets go (out of sight).
    listsBottom = -10;
    fireEvent.scroll(window);
    await waitFor(() =>
      expect(results).not.toHaveClass("meeting-results--pinned"),
    );
    expect(results).toHaveClass("meeting-results--picking");

    // Back up to the lists: pinned again, without pulling the page to the
    // control that has focus.
    HTMLElement.prototype.scrollIntoView.mockClear();
    listsBottom = 900;
    fireEvent.scroll(window);
    await waitFor(() => expect(results).toHaveClass("meeting-results--pinned"));
    expect(HTMLElement.prototype.scrollIntoView).not.toHaveBeenCalled();

    // The calendar resizing is measured as well.
    calendarHeight = 300;
    act(() => observers[0].callback([]));
    await waitFor(() =>
      expect(root.style.getPropertyValue("--rv-pinned-calendar-h")).toBe(
        "300px",
      ),
    );

    // Closing ends picking and clears it all.
    await userEvent.click(summary);
    expect(results).not.toHaveClass("meeting-results--picking");
    expect(root.style.getPropertyValue("--rv-pinned-calendar-h")).toBe("");
    expect(calendar.style.getPropertyValue("--rv-pinned-top")).toBe("");
    expect(observers[0].disconnected).toBe(true);

    // Reopened from a summary that is not covered: no scroll.
    summary.getBoundingClientRect = () => box(600, 50);
    await openOtherTimes();
    await waitFor(() =>
      expect(root.style.getPropertyValue("--rv-pinned-calendar-h")).toBe(
        "300px",
      ),
    );
    expect(HTMLElement.prototype.scrollIntoView).not.toHaveBeenCalled();
  } finally {
    global.ResizeObserver = originalObserver;
    HTMLElement.prototype.scrollIntoView = originalScroll;
    nowSpy.mockRestore();
  }
});
