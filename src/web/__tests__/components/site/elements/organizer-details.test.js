/**
 * @jest-environment jsdom
 */

import "@/__tests__/components/site/support/page-mocks";

import "@testing-library/jest-dom";

import { fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import EventDetailsGrid from "@/components/event/EventDetailsGrid";
import { resetInterface } from "@/__tests__/components/site/support/interface";

describe("small UI modules", () => {
  beforeEach(resetInterface);

  test("EventDetailsGrid organizer variant counts blocked slots in the schedule tile", () => {
    const event = {
      mode: "mixed",
      startTime: "09:00",
      endTime: "17:00",
      crossesMidnight: false,
      days: [1, 2],
      timezone: "America/New_York",
      status: "active",
      accessMode: "open_link",
      meetingDurationMinutes: 60,
      slotMinutes: 30,
      resultsRevision: 4,
      code: "ABC123",
      location: "Room 4",
      responseDeadline: "2026-07-08T12:00:00.000Z",
      blockedSlots: { "weekday:1": [0, 1], "weekday:2": [5] },
    };
    const { rerender } = render(
      <EventDetailsGrid event={event} variant="organizer" />,
    );
    const overview = screen.getByLabelText("Event overview");
    expect(
      within(overview).getByText(
        "9:00 AM - 5:00 PM · America/New_York · 3 slots blocked",
      ),
    ).toBeInTheDocument();
    expect(within(overview).getByText("Mon, Tue")).toBeInTheDocument();
    expect(
      within(overview).getByText(/^Deadline .*8:00:00\sAM EDT$/),
    ).toBeInTheDocument();
    expect(
      within(overview).getByText("Mixed · 60 minutes"),
    ).toBeInTheDocument();
    expect(within(overview).getByText("Anyone with code")).toBeInTheDocument();
    expect(within(overview).getByText("Room 4")).toBeInTheDocument();
    expect(
      within(overview).queryByText("Confirmed meeting"),
    ).not.toBeInTheDocument();

    // Empty, missing and malformed maps all read as no blocked slots.
    for (const blockedSlots of [
      {},
      undefined,
      "nope",
      { "weekday:1": "not-a-list" },
    ]) {
      rerender(
        <EventDetailsGrid
          event={{ ...event, blockedSlots }}
          variant="organizer"
        />,
      );
      expect(
        screen.getByText("9:00 AM - 5:00 PM · America/New_York"),
      ).toBeInTheDocument();
      expect(screen.queryByText(/slots blocked/)).not.toBeInTheDocument();
    }
  });

  test("EventDetailsGrid organizer variant toggles details and honours extra cards", async () => {
    render(
      <EventDetailsGrid
        variant="organizer"
        event={{
          mode: "virtual",
          startTime: "09:00",
          endTime: "10:00",
          daySelectionType: "specific_dates",
          specificDates: ["2026-07-08", "2026-07-09"],
          timezone: "UTC",
          status: "finalized",
          code: "XYZ789",
          finalMeeting: {
            startsAt: "2026-07-20T09:00:00.000Z",
            endsAt: "2026-07-20T10:00:00.000Z",
            channel: "virtual",
          },
        }}
        extraCards={[
          { label: "Access", value: "Roster" },
          { label: "Meeting duration", value: "45 minutes" },
          { label: "Result revision", value: 9 },
        ]}
      />,
    );
    expect(screen.getByText("Jul 8–9, 2026")).toBeInTheDocument();
    expect(screen.getByText("9:00 AM - 10:00 AM · UTC")).toBeInTheDocument();
    expect(screen.getByText("Virtual · 45 minutes")).toBeInTheDocument();
    expect(screen.getByText("Roster")).toBeInTheDocument();
    expect(screen.getByText("No deadline")).toBeInTheDocument();
    expect(screen.getByText("Location not set")).toBeInTheDocument();
    expect(screen.getByText("Confirmed meeting")).toBeInTheDocument();
    expect(screen.getByText("Virtual · Location not set")).toBeInTheDocument();

    const toggle = screen.getByRole("button", { name: "Show all details" });
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByText("Event code")).not.toBeInTheDocument();
    await userEvent.click(toggle);
    const details = screen.getByLabelText("Additional event details");
    expect(within(details).getByText("XYZ789")).toBeInTheDocument();
    expect(within(details).getByText("Finalized")).toBeInTheDocument();
    expect(within(details).getByText("9")).toBeInTheDocument();
    expect(within(details).getByText("30 minutes")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Hide details" }));
    expect(screen.queryByText("Event code")).not.toBeInTheDocument();

    // Bare events fall back on every tile.
    render(<EventDetailsGrid variant="organizer" event={{}} />);
    expect(screen.getByText("Days not set")).toBeInTheDocument();
    expect(screen.getByText("Not set - Not set · UTC")).toBeInTheDocument();
    expect(screen.getByText("In-Person · 30 minutes")).toBeInTheDocument();
    expect(screen.getByText("Invite only")).toBeInTheDocument();
  });

  test("EventDetailsGrid organizer details show how participants start", () => {
    const { rerender } = render(
      <EventDetailsGrid
        variant="organizer"
        event={{
          code: "ORG1",
          slotMinutes: 30,
          status: "active",
          startingAvailability: "available",
        }}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Show all details" }));
    expect(
      screen.getByText("Participants start as").nextElementSibling,
    ).toHaveTextContent("Available");

    rerender(
      <EventDetailsGrid
        variant="organizer"
        event={{
          code: "ORG1",
          slotMinutes: 30,
          status: "active",
          startingAvailability: "busy",
        }}
      />,
    );
    expect(
      screen.getByText("Participants start as").nextElementSibling,
    ).toHaveTextContent("Busy");
  });
});
