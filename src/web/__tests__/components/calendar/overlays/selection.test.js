/**
 * @jest-environment jsdom
 */

import "@testing-library/jest-dom";

import { act } from "@testing-library/react";
import MeetingCalendar from "@/components/schedule/MeetingCalendar";
import {
  buildColumns,
  normalizeSlotGroups,
  selectionFromWindow,
} from "@/lib/meetingWindows";
import { createLocalDateTimeResolver } from "@/lib/shared/time";
import {
  resetCalendar,
  renderCalendar,
} from "@/__tests__/components/calendar/support/calendar";
import {
  weeklyEvent,
  results,
  NOW,
} from "@/__tests__/components/calendar/support/calendar-events";

describe("MeetingCalendar", () => {
  beforeEach(resetCalendar);

  test("leaves out a preview that is the pick or can no longer start, and scrolls the grid to what is pointed at", async () => {
    const preview = {
      startsAt: "2026-09-16T10:00:00Z",
      slotIndices: [6, 7],
      groupKey: "weekday:3",
      label: "10:00 · 20%",
    };
    const candidate = () =>
      document.querySelector(".meeting-calendar__block--candidate");
    const picked = selectionFromWindow({
      column: buildColumns({
        groups: normalizeSlotGroups(weeklyEvent),
        view: { weekStart: "2026-09-13" },
        resolver: createLocalDateTimeResolver("UTC"),
      })[1],
      row: 2,
      k: 2,
      channel: "inperson",
      results,
      event: weeklyEvent,
    });
    const props = {
      event: weeklyEvent,
      results,
      channel: "inperson",
      onSelect: jest.fn(),
      onChannelChange: jest.fn(),
      now: NOW,
    };
    const { rerender } = renderCalendar({ previewWindow: preview });
    expect(candidate()).not.toBeNull();
    // The grid (never the page) scrolls to it.
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    expect(HTMLElement.prototype.scrollTo).toHaveBeenCalled();
    expect(HTMLElement.prototype.scrollIntoView).not.toHaveBeenCalled();

    // The same window as the pick: only the Selected block shows.
    rerender(
      <MeetingCalendar {...props} previewWindow={preview} selection={picked} />,
    );
    expect(candidate()).toBeNull();
    expect(
      document.querySelector(".meeting-calendar__block--selected"),
    ).not.toBeNull();

    // A time that has started is not previewed.
    rerender(
      <MeetingCalendar
        {...props}
        previewWindow={preview}
        now={Date.parse("2026-09-16T10:05:00Z")}
      />,
    );
    expect(candidate()).toBeNull();
  });
});
