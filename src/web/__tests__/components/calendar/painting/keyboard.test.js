/**
 * @jest-environment jsdom
 */

import "@testing-library/jest-dom";

import { act, fireEvent, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import {
  resetCalendar,
  cell,
  tabbableCells,
  columnHeaders,
} from "@/__tests__/components/calendar/support/calendar";
import {
  resetPaintSurface,
  restorePaintSurface,
  renderPainting,
  down,
  gridElement,
} from "@/__tests__/components/calendar/support/paint-surface";
import { weeklyEvent } from "@/__tests__/components/calendar/support/calendar-events";

describe("MeetingCalendar", () => {
  beforeEach(resetCalendar);

  describe("blocked-times painting", () => {
    beforeEach(resetPaintSurface);

    afterEach(restorePaintSurface);

    test("the right button, a non-cell, and a read-only surface paint nothing", () => {
      const { onPaint, onSelect, unmount } = renderPainting();
      down(cell(0), { button: 2 });
      // Headers and the time column are not paint targets.
      down(gridElement().querySelector('[role="columnheader"]'));
      down(gridElement().querySelector('[role="rowheader"]'));
      expect(onPaint).not.toHaveBeenCalled();
      unmount();

      const readOnly = renderPainting({
        readOnly: true,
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
      expect(gridElement()).toHaveAttribute("aria-readonly", "true");
      // A read-only surface names itself, keeps the confirmed meeting in
      // view, and its instructions say painting is off.
      expect(screen.getByText("Blocked times (read-only)")).toBeInTheDocument();
      expect(
        document.querySelector(".meeting-calendar__block--confirmed"),
      ).not.toBeNull();
      expect(
        document.getElementById(gridElement().getAttribute("aria-describedby")),
      ).toHaveTextContent(/read-only for this event/);
      expect(cell(0)).toHaveAttribute("aria-readonly", "true");
      expect(cell(0)).toHaveAttribute("data-blocked-paint", "true");
      // Still reachable from the keyboard.
      expect(tabbableCells().map((c) => c.dataset.cellIdx)).toEqual(["0"]);
      down(cell(1));
      fireEvent.keyDown(cell(1), { key: "Enter" });
      expect(readOnly.onPaint).not.toHaveBeenCalled();
      expect(readOnly.onSelect).not.toHaveBeenCalled();
      expect(onSelect).not.toHaveBeenCalled();
    });

    test("Enter and Space paint the focused cell while arrows and paging still move", () => {
      const { onPaint, onSelect } = renderPainting();

      act(() => cell(0).focus());
      fireEvent.keyDown(cell(0), { key: "Enter" });
      expect(onPaint).toHaveBeenLastCalledWith(0);
      fireEvent.keyDown(cell(0), { key: "ArrowDown" });
      expect(document.activeElement).toBe(cell(1));
      fireEvent.keyDown(cell(1), { key: " " });
      expect(onPaint).toHaveBeenLastCalledWith(1);
      expect(onPaint).toHaveBeenCalledTimes(2);
      expect(onSelect).not.toHaveBeenCalled();

      fireEvent.keyDown(cell(1), { key: "PageDown" });
      expect(gridElement()).toHaveAccessibleName(
        "Meeting time calendar, Sep 20 – 26, 2026, marking blocked times",
      );
      expect(document.activeElement).toBe(cell(1));
    });

    test("past cells take paint too, and weekly marks repeat in every week", async () => {
      // Now sits after the first Monday slot: cell 0 would be `past`.
      const { onPaint } = renderPainting({
        now: Date.parse("2026-09-14T09:15:00Z"),
      });
      expect(cell(0)).not.toHaveAttribute("data-state");
      down(cell(0));
      expect(onPaint).toHaveBeenCalledWith(0);

      expect(cell(0)).toHaveAttribute("data-blocked-paint", "true");
      await userEvent.click(screen.getByRole("button", { name: "Next week" }));
      expect(columnHeaders()).toEqual(["Mon, Sep 21", "Wed, Sep 23"]);
      expect(cell(0)).toHaveAttribute("data-blocked-paint", "true");
    });

    test("hover shows no preview while painting", () => {
      renderPainting();
      fireEvent.pointerOver(cell(1));
      expect(
        document.querySelector(".meeting-calendar__block--preview"),
      ).toBeNull();
    });
  });
});
