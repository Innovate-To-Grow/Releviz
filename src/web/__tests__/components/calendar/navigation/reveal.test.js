/**
 * @jest-environment jsdom
 */

import "@testing-library/jest-dom";

import { createRef } from "react";
import { act, waitFor } from "@testing-library/react";
import {
  resetCalendar,
  renderCalendar,
  columnHeaders,
  tabbableCells,
} from "@/__tests__/components/calendar/support/calendar";

describe("MeetingCalendar", () => {
  beforeEach(resetCalendar);

  test("reveals a window in another week and scrolls only the calendar to its first cell", async () => {
    const ref = createRef();
    renderCalendar({ ref });
    expect(columnHeaders()).toEqual(["Mon, Sep 14", "Wed, Sep 16"]);

    act(() => {
      ref.current.reveal({
        startsAt: "2026-09-23T10:00:00Z",
        slotIndices: [6, 7],
        groupKey: "weekday:3",
      });
    });

    expect(columnHeaders()).toEqual(["Mon, Sep 21", "Wed, Sep 23"]);
    const scroller = document.querySelector(".meeting-calendar__scroll");
    await waitFor(() =>
      expect(HTMLElement.prototype.scrollTo).toHaveBeenCalledWith({
        top: expect.any(Number),
        left: expect.any(Number),
        behavior: "smooth",
      }),
    );
    // Only the calendar's own scroll container moves. `scrollIntoView` would
    // also scroll the page and fight the jump to the Finalize section.
    expect(HTMLElement.prototype.scrollTo.mock.contexts).toEqual([scroller]);
    expect(HTMLElement.prototype.scrollIntoView).not.toHaveBeenCalled();
    expect(tabbableCells().map((c) => c.dataset.cellIdx)).toEqual(["6"]);
  });

  test("reveals without animation when reduced motion is preferred", async () => {
    window.matchMedia = jest.fn().mockReturnValue({ matches: true });
    const ref = createRef();
    renderCalendar({ ref });

    act(() => {
      ref.current.reveal({
        startsAt: "2026-09-07T09:00:00Z",
        slotIndices: [0, 1],
        groupKey: "weekday:1",
      });
    });

    expect(columnHeaders()).toEqual(["Mon, Sep 7", "Wed, Sep 9"]);
    await waitFor(() =>
      expect(HTMLElement.prototype.scrollTo).toHaveBeenCalledWith(
        expect.objectContaining({ behavior: "auto" }),
      ),
    );
    expect(window.matchMedia).toHaveBeenCalledWith(
      "(prefers-reduced-motion: reduce)",
    );
    expect(HTMLElement.prototype.scrollTo.mock.contexts).toEqual([
      document.querySelector(".meeting-calendar__scroll"),
    ]);
    expect(HTMLElement.prototype.scrollIntoView).not.toHaveBeenCalled();
  });
});
