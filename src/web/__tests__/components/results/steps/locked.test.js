/**
 * @jest-environment jsdom
 */

import "@/__tests__/components/results/support/api-mocks";

import "@testing-library/jest-dom";

import { resultsAreCurrent } from "@/__tests__/components/results/support/freshness";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { resetPanel } from "@/__tests__/components/results/support/panel";
import {
  DATED_NOW,
  datedEvent,
} from "@/__tests__/components/results/fixtures/dates";
import {
  mockDatedSnapshot,
  PickingTimeTable,
  openOtherTimes,
  otherChips,
} from "@/__tests__/components/results/fixtures/other-times";
import {
  timeTableProps,
  toggleRecommendedTimes,
} from "@/__tests__/components/results/fixtures/time-table";

beforeEach(resetPanel);

test("a finalized meeting locks picking until the event is reactivated", async () => {
  const nowSpy = jest.spyOn(Date, "now").mockReturnValue(DATED_NOW);
  try {
    mockDatedSnapshot();
    const onSelect = jest.fn();
    const props = timeTableProps(datedEvent, { onSelect });
    const { rerender } = render(<PickingTimeTable {...props} />);
    await resultsAreCurrent(7);
    const cellAt = (index) =>
      screen
        .getByRole("grid", { name: /^Meeting time calendar/ })
        .querySelector(`[data-cell-idx="${index}"]`);
    // Picked on the calendar, with both lists open: the calendar is picking,
    // outlines the recommended times and previews the pointed-at time.
    await userEvent.click(cellAt(1));
    await toggleRecommendedTimes();
    await openOtherTimes();
    const results = document.querySelector(".meeting-results");
    expect(results).toHaveClass("meeting-results--picking");
    expect(
      document.querySelector(".meeting-calendar__block--rank"),
    ).not.toBeNull();
    onSelect.mockClear();

    // Finalized (here, or live from elsewhere): the lists fold away and
    // leave Finalize, and the pick stops being drawn over the meeting.
    const finalizedEvent = {
      ...datedEvent,
      status: "finalized",
      finalMeeting: {
        startsAt: "2026-08-20T09:30:00Z",
        endsAt: "2026-08-20T10:30:00Z",
        channel: "inperson",
        location: "Room 4",
        active: true,
      },
    };
    // Focus is on an Other times chip when the finalization lands (from
    // elsewhere): the chip goes, and focus moves to Download, not the page.
    const other = document.getElementById("organizer-other-times");
    otherChips(other)[0].focus();
    rerender(<PickingTimeTable {...props} event={finalizedEvent} />);
    expect(
      screen.getByRole("button", { name: "Download calendar (.ics)" }),
    ).toHaveFocus();
    const finalize = document.getElementById("organizer-finalize");
    expect(document.getElementById("organizer-recommended-times")).toBeNull();
    expect(document.getElementById("organizer-other-times")).toBeNull();
    expect(finalize).toHaveTextContent(
      "This meeting is finalized. Reactivate the event to choose a different time.",
    );
    expect(finalize).not.toHaveTextContent(
      "Confirm the selected time and email calendar invitations.",
    );
    expect(
      screen.getByText(
        "Group availability for a 60-minute meeting. The meeting is finalized: reactivate the event to pick a different time.",
      ),
    ).toBeInTheDocument();
    expect(results).not.toHaveClass("meeting-results--picking");
    expect(document.querySelector(".meeting-calendar__block--rank")).toBeNull();
    const grid = screen.getByRole("grid", { name: /^Meeting time calendar/ });
    expect(grid).toHaveAttribute("aria-readonly", "true");
    expect(grid).toHaveAccessibleDescription(
      "The meeting is finalized. Reactivate the event to pick a different time.",
    );
    expect(
      document.querySelector(".meeting-calendar__block--selected"),
    ).toBeNull();
    expect(
      document.querySelector(".meeting-calendar__block--confirmed"),
    ).toHaveTextContent("Confirmed");
    await userEvent.click(cellAt(0));
    expect(onSelect).not.toHaveBeenCalled();

    // Reactivated: picking is back, with both lists closed.
    rerender(<PickingTimeTable {...props} event={{ ...datedEvent }} />);
    expect(
      document.getElementById("organizer-recommended-times"),
    ).not.toHaveAttribute("open");
    expect(
      document.getElementById("organizer-other-times"),
    ).not.toHaveAttribute("open");
    expect(results).not.toHaveClass("meeting-results--picking");
    expect(
      screen.getByRole("grid", { name: /^Meeting time calendar/ }),
    ).not.toHaveAttribute("aria-readonly");
    expect(finalize).toHaveTextContent(
      "Confirm the selected time and email calendar invitations.",
    );
    await userEvent.click(cellAt(0));
    expect(onSelect).toHaveBeenCalledWith(
      expect.objectContaining({ startsAt: "2026-08-20T09:00:00Z" }),
    );
  } finally {
    nowSpy.mockRestore();
  }
});
