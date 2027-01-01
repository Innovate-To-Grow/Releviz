/**
 * @jest-environment jsdom
 */

import "@testing-library/jest-dom";

import { screen } from "@testing-library/react";
import { render, within } from "@testing-library/react";
import EventDetailsGrid from "@/components/event/EventDetailsGrid";
describe("small UI modules", () => {
  test("EventDetailsGrid shows specific dates as compact ranges", () => {
    const demoDates = [
      "2026-10-12",
      "2026-10-05",
      "2026-10-06",
      "2026-10-07",
      "2026-10-08",
      "2026-10-09",
      "2026-10-13",
      "2026-10-14",
      "2026-10-15",
      "2026-10-16",
    ];
    const event = {
      daySelectionType: "specific_dates",
      specificDates: demoDates,
      days: [1, 2],
      startTime: "09:00",
      endTime: "17:00",
      timezone: "UTC",
    };
    const { rerender } = render(
      <EventDetailsGrid event={event} variant="organizer" />,
    );
    const schedule = screen.getByText("Schedule").closest("div");
    expect(within(schedule).getByText("Oct 5–9, 12–16, 2026")).toBeVisible();
    expect(screen.queryByText(/2026-10-05/)).not.toBeInTheDocument();

    rerender(<EventDetailsGrid event={event} />);
    expect(screen.getByText("Response days").nextSibling).toHaveTextContent(
      "Oct 5–9, 12–16, 2026",
    );

    rerender(
      <EventDetailsGrid
        event={{ ...event, specificDates: [] }}
        variant="organizer"
      />,
    );
    expect(screen.getByText("Days not set")).toBeInTheDocument();
  });
});
