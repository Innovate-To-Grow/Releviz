/**
 * @jest-environment jsdom
 */

import "@testing-library/jest-dom";

import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import MeetingCalendar from "@/components/schedule/MeetingCalendar";
import {
  resetCalendar,
  cell,
} from "@/__tests__/components/calendar/support/calendar";
import {
  resetPaintSurface,
  restorePaintSurface,
  renderPainting,
  marks,
  down,
} from "@/__tests__/components/calendar/support/paint-surface";
import {
  weeklyEvent,
  results,
  NOW,
} from "@/__tests__/components/calendar/support/calendar-events";

describe("MeetingCalendar", () => {
  beforeEach(resetCalendar);

  describe("blocked-times painting", () => {
    beforeEach(resetPaintSurface);

    afterEach(restorePaintSurface);

    test("the paint surface is the same on either channel", async () => {
      const mixedEvent = { ...weeklyEvent, mode: "mixed" };
      const { onChannelChange, onPaint, rerender } = renderPainting({
        event: mixedEvent,
      });
      await userEvent.click(screen.getByRole("button", { name: "Virtual" }));
      expect(onChannelChange).toHaveBeenCalledWith("virtual");

      // The workspace switches the channel; blocks are per slot, not per
      // channel, so the marks stay and painting carries on.
      rerender(
        <MeetingCalendar
          event={mixedEvent}
          results={results}
          channel="virtual"
          onSelect={jest.fn()}
          onChannelChange={onChannelChange}
          now={NOW}
          blockedEditing={{ marks, onPaint, readOnly: false }}
        />,
      );
      expect(screen.getByRole("button", { name: "Virtual" })).toHaveAttribute(
        "aria-pressed",
        "true",
      );
      expect(cell(0)).toHaveAttribute("data-blocked-paint", "true");
      expect(cell(0)).toHaveAttribute(
        "aria-label",
        expect.stringContaining("blocked"),
      );
      down(cell(1));
      expect(onPaint).toHaveBeenCalledWith(1);
    });

    test("leaving painting restores the picker", async () => {
      const { onSelect, onPaint, rerender } = renderPainting({
        showRankedWindows: true,
      });
      expect(document.querySelector("[data-blocked-paint]")).not.toBeNull();

      rerender(
        <MeetingCalendar
          event={weeklyEvent}
          results={results}
          channel="inperson"
          onSelect={onSelect}
          onChannelChange={jest.fn()}
          now={NOW}
          showRankedWindows
          blockedEditing={null}
        />,
      );
      expect(document.querySelector("[data-blocked-paint]")).toBeNull();
      expect(cell(0)).toHaveAttribute("data-state", "startable");
      expect(
        screen.getByRole("group", { name: "Shading" }),
      ).toBeInTheDocument();
      expect(screen.getByText("Selected window")).toBeInTheDocument();
      expect(
        document.querySelector(".meeting-calendar__block--rank"),
      ).not.toBeNull();
      expect(document.querySelector(".meeting-calendar")).not.toHaveClass(
        "meeting-calendar--painting",
      );
      await userEvent.click(cell(1));
      expect(onSelect).toHaveBeenCalledTimes(1);
      expect(onPaint).not.toHaveBeenCalled();
    });

    test("an event without slots shows the empty state while painting", () => {
      renderPainting({
        event: { ...weeklyEvent, slotGroups: [] },
        paintMarks: [],
      });
      expect(
        screen.getByRole("heading", {
          name: "No schedule slots are configured.",
        }),
      ).toBeInTheDocument();
      expect(screen.queryByRole("grid")).not.toBeInTheDocument();
    });
  });
});
