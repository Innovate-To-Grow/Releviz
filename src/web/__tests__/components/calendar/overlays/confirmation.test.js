/**
 * @jest-environment jsdom
 */

import "@testing-library/jest-dom";

import { screen, within } from "@testing-library/react";
import {
  resetCalendar,
  renderCalendar,
} from "@/__tests__/components/calendar/support/calendar";
import { weeklyEvent } from "@/__tests__/components/calendar/support/calendar-events";

describe("MeetingCalendar", () => {
  beforeEach(resetCalendar);

  test("draws the confirmed meeting for finalized events", () => {
    renderCalendar({
      event: {
        ...weeklyEvent,
        status: "finalized",
        finalMeeting: {
          startsAt: "2026-09-14T09:30:00Z",
          endsAt: "2026-09-14T10:30:00Z",
          channel: "inperson",
        },
      },
    });

    const confirmed = document.querySelector(
      ".meeting-calendar__block--confirmed",
    );
    expect(confirmed).toHaveTextContent("Confirmed");
    expect(confirmed.style.getPropertyValue("--rv-cal-col")).toBe("0");
    expect(confirmed.style.getPropertyValue("--rv-cal-row")).toBe("1");
    expect(confirmed.style.getPropertyValue("--rv-cal-span")).toBe("2");
    const legend = screen.getByRole("list", { name: "Calendar legend" });
    expect(within(legend).getByText("Confirmed meeting")).toBeInTheDocument();
    expect(within(legend).queryByText("Available", { exact: true })).toBeNull();
  });

  test("opens on the week of the confirmed meeting", () => {
    renderCalendar({
      event: {
        ...weeklyEvent,
        status: "finalized",
        finalMeeting: {
          startsAt: "2026-10-05T09:30:00Z",
          endsAt: "2026-10-05T10:30:00Z",
          channel: "inperson",
        },
      },
    });

    expect(
      screen.getByRole("grid", {
        name: "Meeting time calendar, Oct 4 – 10, 2026",
      }),
    ).toBeInTheDocument();
    expect(document.querySelector(".meeting-calendar")).toHaveClass(
      "meeting-calendar--finalized",
    );
    const confirmed = document.querySelector(
      ".meeting-calendar__block--confirmed",
    );
    expect(confirmed.style.getPropertyValue("--rv-cal-col")).toBe("0");
    expect(confirmed.style.getPropertyValue("--rv-cal-row")).toBe("1");
  });

  test("hides the confirmed block when it belongs to the other channel", () => {
    renderCalendar({
      event: {
        ...weeklyEvent,
        mode: "mixed",
        finalMeeting: {
          startsAt: "2026-09-14T09:30:00Z",
          endsAt: "2026-09-14T10:30:00Z",
          channel: "virtual",
        },
      },
    });

    expect(
      document.querySelector(".meeting-calendar__block--confirmed"),
    ).toBeNull();
    expect(screen.getByText("Confirmed meeting")).toBeInTheDocument();
  });
});
