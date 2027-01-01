/**
 * @jest-environment jsdom
 */

import "@testing-library/jest-dom";

import { fireEvent, screen } from "@testing-library/react";
import MeetingCalendar from "@/components/schedule/MeetingCalendar";
import {
  resetCalendar,
  renderCalendar,
  cell,
  columnHeaders,
} from "@/__tests__/components/calendar/support/calendar";
import {
  weeklyEvent,
  results,
  NOW,
} from "@/__tests__/components/calendar/support/calendar-events";

describe("MeetingCalendar", () => {
  beforeEach(resetCalendar);

  test("shows an empty state when no slot groups are configured", () => {
    renderCalendar({ event: { ...weeklyEvent, slotGroups: [] } });

    expect(
      screen.getByRole("heading", {
        level: 4,
        name: "No schedule slots are configured.",
      }),
    ).toBeInTheDocument();
    expect(screen.queryByRole("grid")).toBeNull();
    expect(screen.queryByRole("button", { name: "Next week" })).toBeNull();
    expect(document.querySelector("[data-cell-idx]")).toBeNull();
  });

  test("explains an unusable duration and an unknown time zone without offering picks", () => {
    const { rerender } = renderCalendar({
      event: { ...weeklyEvent, meetingDurationMinutes: 45 },
    });
    expect(cell(0)).toHaveAttribute("aria-disabled", "true");
    expect(cell(0)).toHaveAttribute("data-state", "invalid-duration");
    expect(cell(0)).toHaveAttribute(
      "aria-label",
      expect.stringContaining("No meeting window can start here."),
    );
    expect(
      screen.getByText(/meeting duration .*slot length/i),
    ).toBeInTheDocument();

    // A time zone the browser cannot resolve leaves every boundary broken,
    // and "This week" still lands on the UTC week of today.
    rerender(
      <MeetingCalendar
        event={{ ...weeklyEvent, timezone: "Mars/Olympus_Mons" }}
        results={results}
        channel="inperson"
        onSelect={jest.fn()}
        now={NOW}
      />,
    );
    expect(cell(0)).toHaveAttribute("data-state", "dst");
    expect(cell(0)).toHaveAttribute(
      "aria-label",
      expect.stringContaining("Enter a valid IANA event timezone."),
    );
    fireEvent.click(screen.getByRole("button", { name: "Next week" }));
    expect(columnHeaders()).toEqual(["Mon, Sep 14", "Wed, Sep 16"]);
    fireEvent.click(screen.getByRole("button", { name: "This week" }));
    expect(columnHeaders()).toEqual(["Mon, Sep 7", "Wed, Sep 9"]);
  });
});
