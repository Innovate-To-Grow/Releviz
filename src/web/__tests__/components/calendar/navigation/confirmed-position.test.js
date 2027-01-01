/**
 * @jest-environment jsdom
 */

import "@testing-library/jest-dom";

import { fireEvent, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import MeetingCalendar from "@/components/schedule/MeetingCalendar";
import { selectionFromRecommendation } from "@/lib/meetingWindows";
import {
  resetCalendar,
  renderCalendar,
  columnHeaders,
  cell,
  tabbableCells,
} from "@/__tests__/components/calendar/support/calendar";
import {
  recommendation,
  weeklyEvent,
  NOW,
  results,
} from "@/__tests__/components/calendar/support/calendar-events";

describe("MeetingCalendar", () => {
  beforeEach(resetCalendar);

  test("opens a locked calendar on the confirmed meeting, not the hidden pick", () => {
    // Picked in the week of Sep 21, then finalized elsewhere for Sep 14.
    const selection = selectionFromRecommendation(
      {
        ...recommendation,
        suggestedStartsAt: "2026-09-21T09:30:00Z",
        suggestedEndsAt: "2026-09-21T10:30:00Z",
      },
      weeklyEvent,
      { now: NOW },
    );
    const event = {
      ...weeklyEvent,
      status: "finalized",
      finalMeeting: {
        startsAt: "2026-09-14T09:30:00Z",
        endsAt: "2026-09-14T10:30:00Z",
        channel: "inperson",
      },
    };
    const { rerender, onSelect } = renderCalendar({ event, selection });
    expect(columnHeaders()).toEqual(["Mon, Sep 21", "Wed, Sep 23"]);

    rerender(
      <MeetingCalendar
        event={event}
        results={results}
        channel="inperson"
        onSelect={onSelect}
        now={NOW}
        selection={selection}
        pickLock="Picking is off."
      />,
    );
    expect(columnHeaders()).toEqual(["Mon, Sep 14", "Wed, Sep 16"]);
    expect(
      document.querySelector(".meeting-calendar__block--confirmed"),
    ).not.toBeNull();

    // The read-only Blocked times surface keeps the confirmed meeting too.
    rerender(
      <MeetingCalendar
        event={event}
        results={results}
        channel="inperson"
        onSelect={onSelect}
        now={NOW}
        selection={selection}
        pickLock="Picking is off."
        blockedEditing={{ marks: [], onPaint: jest.fn(), readOnly: true }}
      />,
    );
    expect(columnHeaders()).toEqual(["Mon, Sep 14", "Wed, Sep 16"]);
    expect(
      document.querySelector(".meeting-calendar__block--confirmed"),
    ).not.toBeNull();
  });

  test("locking brings a browsed calendar back to the confirmed meeting", async () => {
    const event = {
      ...weeklyEvent,
      finalMeeting: {
        startsAt: "2026-09-14T09:30:00Z",
        endsAt: "2026-09-14T10:30:00Z",
        channel: "inperson",
      },
    };
    const { rerender, onSelect } = renderCalendar({ event });
    await userEvent.click(screen.getByRole("button", { name: "Next week" }));
    await userEvent.click(screen.getByRole("button", { name: "Next week" }));
    expect(columnHeaders()).toEqual(["Mon, Sep 28", "Wed, Sep 30"]);
    await userEvent.click(cell(4));
    expect(tabbableCells()).toEqual([cell(4)]);

    rerender(
      <MeetingCalendar
        event={{ ...event, status: "finalized" }}
        results={results}
        channel="inperson"
        onSelect={onSelect}
        now={NOW}
        pickLock="Picking is off."
      />,
    );
    expect(columnHeaders()).toEqual(["Mon, Sep 14", "Wed, Sep 16"]);
    // The tab stop moves with it, to the confirmed meeting.
    expect(tabbableCells()).toEqual([cell(1)]);
  });

  test("keeps the confirmed meeting as the tab stop while it is not locked", () => {
    renderCalendar({
      event: {
        ...weeklyEvent,
        finalMeeting: {
          startsAt: "2026-09-16T09:00:00Z",
          endsAt: "2026-09-16T10:00:00Z",
          channel: "inperson",
        },
      },
    });

    // Before the best recommended time (Monday 09:30).
    expect(tabbableCells()).toEqual([cell(4)]);
    expect(screen.getByRole("grid")).not.toHaveAttribute("aria-readonly");
  });

  test("drops the picking hints while picking is locked", () => {
    const lock = "Picking is off.";
    const { unmount } = renderCalendar({ results: null, pickLock: lock });
    const note = document.querySelector(".meeting-calendar__note");
    expect(note).toHaveTextContent(
      /^Availability shading appears once the first results snapshot is ready\.$/,
    );
    unmount();

    // A meeting length that fits no window: no "cannot be picked" note.
    const odd = renderCalendar({
      event: { ...weeklyEvent, meetingDurationMinutes: 45 },
      pickLock: lock,
    });
    expect(document.querySelector(".meeting-calendar__note")).toBeNull();
    odd.unmount();

    // A range where nothing can start any more: no "move on" note either.
    renderCalendar({ now: Date.parse("2027-01-01T00:00:00Z"), pickLock: lock });
    fireEvent.click(screen.getByRole("button", { name: "Previous week" }));
    expect(document.querySelector(".meeting-calendar__note")).toBeNull();
  });
});
