/**
 * @jest-environment jsdom
 */

import "@/__tests__/components/site/support/page-mocks";

import "@testing-library/jest-dom";

import { render, screen } from "@testing-library/react";
import EventDetailsGrid from "@/components/event/EventDetailsGrid";
import { resetInterface } from "@/__tests__/components/site/support/interface";

describe("small UI modules", () => {
  beforeEach(resetInterface);

  test("EventDetailsGrid renders defaults, dates, and extra cards", () => {
    const localeSpy = jest.spyOn(Date.prototype, "toLocaleString");
    render(
      <EventDetailsGrid
        event={{
          name: "Planning",
          mode: "mixed",
          startTime: "09:15",
          endTime: "11:15",
          slotMinutes: 15,
          crossesMidnight: false,
          days: [1, 2],
          location: "Room",
          daySelectionType: "specific_dates",
          specificDates: ["2026-07-08"],
          timezone: "UTC",
          status: "active",
          responseDeadline: "2026-07-08T12:00:00.000Z",
          finalMeeting: {
            startsAt: "2026-07-20T09:00:00.000Z",
            endsAt: "2026-07-20T10:00:00.000Z",
            channel: "virtual",
            location: "Meet link",
          },
        }}
        extraCards={[{ label: "Participants", value: 3 }]}
      />,
    );
    expect(screen.getByText("Planning")).toBeInTheDocument();
    expect(screen.getByText("Mixed")).toBeInTheDocument();
    expect(screen.getByText("Jul 8, 2026")).toBeInTheDocument();
    expect(screen.getByText("UTC")).toBeInTheDocument();
    expect(screen.getByText("Active")).toBeInTheDocument();
    expect(screen.getByText("Virtual · Meet link")).toBeInTheDocument();
    expect(screen.queryByText("No deadline")).not.toBeInTheDocument();
    expect(screen.getByText("3")).toBeInTheDocument();
    expect(localeSpy).toHaveBeenCalledWith(
      [],
      expect.objectContaining({ timeZone: "UTC", timeZoneName: "short" }),
    );
    localeSpy.mockRestore();
  });

  test("EventDetailsGrid renders fallback values", () => {
    render(
      <>
        <EventDetailsGrid event={{}} />
        <EventDetailsGrid event={{ days: [1, 2], timezone: "UTC" }} />
        <EventDetailsGrid
          event={{
            startTime: "23:00",
            endTime: "01:00",
            crossesMidnight: true,
            slotMinutes: 15,
          }}
        />
      </>,
    );
    expect(screen.getAllByText("In-Person")[0]).toBeInTheDocument();
    expect(screen.getAllByText("Not set")[0]).toBeInTheDocument();
    expect(screen.getAllByText("N/A")[0]).toBeInTheDocument();
    expect(screen.getByText("Mon, Tue")).toBeInTheDocument();
    expect(
      screen.getByText("11:00 PM - 1:00 AM (next day)"),
    ).toBeInTheDocument();
  });
});
