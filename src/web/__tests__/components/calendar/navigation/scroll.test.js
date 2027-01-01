/**
 * @jest-environment jsdom
 */

import "@testing-library/jest-dom";

import { createRef } from "react";
import { act, waitFor } from "@testing-library/react";
import {
  resetCalendar,
  renderCalendar,
} from "@/__tests__/components/calendar/support/calendar";
import { stubScrollGeometry } from "@/__tests__/components/calendar/support/geometry";

describe("MeetingCalendar", () => {
  beforeEach(resetCalendar);

  test("scrolls just far enough to uncover a revealed cell hidden under the sticky edges", async () => {
    const ref = createRef();
    renderCalendar({ ref });
    act(() => {
      ref.current.reveal({
        startsAt: "2026-09-23T10:00:00Z",
        slotIndices: [6, 7],
        groupKey: "weekday:3",
      });
    });
    // The cell sits 40px above the viewport and 30px left of it, i.e. under
    // the 44px sticky header and 72px sticky time column once scrolled to.
    const scroller = stubScrollGeometry({
      cellRect: { top: 60, left: -30, width: 80, height: 40 },
      scrollTop: 500,
      scrollLeft: 300,
    });

    await waitFor(() =>
      expect(HTMLElement.prototype.scrollTo).toHaveBeenCalledWith({
        top: 500 - 40 - 44,
        left: 300 - 30 - 72,
        behavior: "smooth",
      }),
    );
    expect(HTMLElement.prototype.scrollTo.mock.contexts).toEqual([scroller]);
  });

  test("falls back to scrollTop/scrollLeft when the container has no scrollTo", async () => {
    delete HTMLElement.prototype.scrollTo;
    const ref = createRef();
    renderCalendar({ ref });
    act(() => {
      ref.current.reveal({
        startsAt: "2026-09-23T10:00:00Z",
        slotIndices: [6, 7],
        groupKey: "weekday:3",
      });
    });
    // The cell pokes 30px past the bottom edge and 60px past the right edge.
    const scroller = stubScrollGeometry({
      cellRect: { top: 390, left: 380, width: 80, height: 40 },
      scrollTop: 500,
      scrollLeft: 300,
    });

    await waitFor(() => expect(scroller.scrollTop).toBe(530));
    expect(scroller.scrollLeft).toBe(360);
    expect(HTMLElement.prototype.scrollIntoView).not.toHaveBeenCalled();
  });
});
