/**
 * @jest-environment jsdom
 */

import "@testing-library/jest-dom";

import { createRef } from "react";
import { act, render } from "@testing-library/react";
import MeetingCalendar from "@/components/schedule/MeetingCalendar";
import {
  resetCalendar,
  tabbableCells,
  columnHeaders,
} from "@/__tests__/components/calendar/support/calendar";
import {
  weeklyEvent,
  results,
  NOW,
} from "@/__tests__/components/calendar/support/calendar-events";

describe("MeetingCalendar", () => {
  beforeEach(resetCalendar);

  test("showWindow moves to a week without moving the grid's tab stop", async () => {
    const calendar = createRef();
    render(
      <MeetingCalendar
        ref={calendar}
        event={weeklyEvent}
        results={results}
        channel="inperson"
        onSelect={jest.fn()}
        onChannelChange={jest.fn()}
        now={NOW}
      />,
    );
    const stop = tabbableCells()[0];
    act(() =>
      calendar.current.showWindow({
        startsAt: "2026-09-23T10:00:00Z",
        slotIndices: [6, 7],
        groupKey: "weekday:3",
      }),
    );
    expect(columnHeaders()[0]).toMatch(/Sep 21/);
    expect(tabbableCells()[0].dataset.cellIdx).toBe(stop.dataset.cellIdx);
    act(() => calendar.current.showWindow(null));
    expect(columnHeaders()[0]).toMatch(/Sep 21/);
  });
});
