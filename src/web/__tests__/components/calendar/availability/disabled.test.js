/**
 * @jest-environment jsdom
 */

import "@testing-library/jest-dom";

import { fireEvent, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import {
  resetCalendar,
  renderCalendar,
  cell,
  columnHeaders,
} from "@/__tests__/components/calendar/support/calendar";
import { weeklyEvent } from "@/__tests__/components/calendar/support/calendar-events";

describe("MeetingCalendar", () => {
  beforeEach(resetCalendar);

  test("disables tail, past, and daylight-saving cells", async () => {
    const { onSelect, unmount } = renderCalendar();

    expect(cell(3)).toHaveAttribute("data-state", "tail");
    expect(cell(3)).toHaveAttribute("aria-disabled", "true");
    expect(cell(3).getAttribute("title")).toContain(
      "Not enough time remains for a 60-minute meeting.",
    );
    expect(cell(7)).toHaveAttribute("data-state", "tail");
    expect(cell(2)).toHaveAttribute("data-state", "startable");

    await userEvent.click(cell(3));
    fireEvent.keyDown(cell(3), { key: "Enter" });
    expect(onSelect).not.toHaveBeenCalled();
    unmount();

    // Now sits between the first and second Monday slots.
    const past = renderCalendar({ now: Date.parse("2026-09-14T09:15:00Z") });
    expect(cell(0)).toHaveAttribute("data-state", "past");
    expect(cell(0)).toHaveAttribute("aria-disabled", "true");
    expect(cell(0).getAttribute("title")).toContain("This time has passed.");
    expect(cell(1)).toHaveAttribute("data-state", "startable");
    await userEvent.click(cell(0));
    expect(past.onSelect).not.toHaveBeenCalled();
    past.unmount();

    // Los Angeles springs forward on Sunday 2026-03-08: 02:00–03:00 does not exist.
    const dstEvent = {
      ...weeklyEvent,
      timezone: "America/Los_Angeles",
      slotGroups: [
        {
          key: "weekday:0",
          slots: ["01:00", "01:30", "02:00", "02:30", "03:00", "03:30"].map(
            (localStart, index) => ({
              index,
              localStart,
              localEnd: ["01:30", "02:00", "02:30", "03:00", "03:30", "04:00"][
                index
              ],
              startDayOffset: 0,
              endDayOffset: 0,
            }),
          ),
        },
      ],
    };
    const dst = renderCalendar({
      event: dstEvent,
      results: null,
      now: Date.parse("2026-03-08T08:30:00Z"),
    });
    expect(columnHeaders()).toEqual(["Sun, Mar 8"]);
    [0, 1, 2, 3].forEach((index) => {
      expect(cell(index)).toHaveAttribute("data-state", "dst");
      expect(cell(index)).toHaveAttribute("aria-disabled", "true");
      expect(cell(index).getAttribute("title")).toContain(
        "That local time does not exist because of a daylight-saving change.",
      );
    });
    expect(cell(4)).toHaveAttribute("data-state", "startable");
    expect(cell(5)).toHaveAttribute("data-state", "tail");
    await userEvent.click(cell(1));
    expect(dst.onSelect).not.toHaveBeenCalled();
    await userEvent.click(cell(4));
    expect(dst.onSelect).toHaveBeenCalledWith(
      expect.objectContaining({
        startsAt: "2026-03-08T10:00:00.000Z",
        endsAt: "2026-03-08T11:00:00.000Z",
        slotIndices: [4, 5],
      }),
    );
    // Next Sunday has no gap, so every window is available again.
    await userEvent.click(screen.getByRole("button", { name: "Next week" }));
    expect(columnHeaders()).toEqual(["Sun, Mar 15"]);
    expect(cell(1)).toHaveAttribute("data-state", "startable");
  });
});
