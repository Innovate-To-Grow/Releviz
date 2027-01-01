/**
 * @jest-environment jsdom
 */

import "@testing-library/jest-dom";

import { act, fireEvent, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import {
  resetCalendar,
  renderCalendar,
  cell,
} from "@/__tests__/components/calendar/support/calendar";
import {
  weeklyEvent,
  weekdaySlots,
  results,
} from "@/__tests__/components/calendar/support/calendar-events";

describe("MeetingCalendar", () => {
  beforeEach(resetCalendar);

  test("moves left and to row ends across three columns and hides the preview over the selection", async () => {
    const threeDayEvent = {
      ...weeklyEvent,
      slotGroups: [
        { key: "weekday:1", slots: weekdaySlots(0) },
        { key: "weekday:2", slots: weekdaySlots(4) },
        { key: "weekday:3", slots: weekdaySlots(8) },
      ],
    };
    const threeDayResults = {
      ...results,
      channels: {
        inperson: {
          weighted: Array(12).fill(0.5),
          unweighted: Array(12).fill(0.5),
        },
      },
    };
    const selection = {
      channel: "inperson",
      startsAt: "2026-09-14T09:00:00.000Z",
      endsAt: "2026-09-14T10:00:00.000Z",
      slotIndices: [0, 1],
      groupKey: "weekday:1",
    };
    renderCalendar({
      event: threeDayEvent,
      results: threeDayResults,
      selection,
    });
    act(() => cell(9).focus());
    fireEvent.keyDown(cell(9), { key: "ArrowLeft" });
    expect(document.activeElement).toBe(cell(5));
    fireEvent.keyDown(cell(5), { key: "End" });
    expect(document.activeElement).toBe(cell(9));
    fireEvent.keyDown(cell(9), { key: "Home" });
    expect(document.activeElement).toBe(cell(1));
    // Unknown keys are ignored, and the row's first column has no left neighbour.
    fireEvent.keyDown(cell(1), { key: "Tab" });
    fireEvent.keyDown(cell(1), { key: "ArrowLeft" });
    expect(document.activeElement).toBe(cell(1));

    // Hovering a cell inside the selected window draws no extra preview.
    await userEvent.hover(cell(0));
    expect(
      document.querySelector(".meeting-calendar__block--preview"),
    ).toBeNull();
    await userEvent.hover(cell(4));
    expect(
      document.querySelector(".meeting-calendar__block--preview"),
    ).not.toBeNull();
  });

  test("labels overnight and offset slots so fall-back times stay distinct", () => {
    const overnightEvent = {
      ...weeklyEvent,
      timezone: "UTC",
      slotGroups: [
        {
          key: "weekday:6",
          slots: [
            {
              index: 0,
              localStart: "23:30",
              localEnd: "00:00",
              startDayOffset: 0,
              endDayOffset: 1,
              startOffset: "-07:00",
            },
            {
              index: 1,
              localStart: "00:00",
              localEnd: "00:30",
              startDayOffset: 1,
              endDayOffset: 1,
              startOffset: "-08:00",
            },
          ],
        },
      ],
    };
    renderCalendar({ event: overnightEvent, results: null });
    expect(cell(0)).toHaveAttribute(
      "aria-label",
      expect.stringContaining("11:30 PM – 12:00 AM +1d (UTC-07:00)"),
    );
    expect(cell(1)).toHaveAttribute(
      "aria-label",
      expect.stringContaining("12:00 AM +1d – 12:30 AM +1d (UTC-08:00)"),
    );
    expect(screen.getByRole("rowheader", { name: /\+1d/ })).toBeInTheDocument();
    expect(
      document.querySelector(".meeting-calendar--overnight"),
    ).not.toBeNull();
  });
});
