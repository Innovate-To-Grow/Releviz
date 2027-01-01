/**
 * @jest-environment jsdom
 */

import "@testing-library/jest-dom";

import { act, fireEvent, screen } from "@testing-library/react";
import {
  resetCalendar,
  renderCalendar,
  cell,
} from "@/__tests__/components/calendar/support/calendar";
import { weeklyEvent } from "@/__tests__/components/calendar/support/calendar-events";

describe("MeetingCalendar", () => {
  beforeEach(resetCalendar);

  test("previews the window on focus and hover only for startable cells", () => {
    renderCalendar();
    const preview = () =>
      document.querySelector(".meeting-calendar__block--preview");
    expect(preview()).toBeNull();

    act(() => cell(2).focus());
    expect(preview()).not.toBeNull();
    expect(preview().style.getPropertyValue("--rv-cal-col")).toBe("0");
    expect(preview().style.getPropertyValue("--rv-cal-row")).toBe("2");
    expect(preview().style.getPropertyValue("--rv-cal-span")).toBe("2");

    // A tail cell cannot start a window, so hovering it shows nothing.
    fireEvent.pointerOver(cell(3));
    expect(preview()).toBeNull();
    fireEvent.pointerOver(cell(5));
    expect(preview().style.getPropertyValue("--rv-cal-col")).toBe("1");
    fireEvent.pointerLeave(screen.getByRole("grid"));
    expect(preview()).toBeNull();
  });

  test("announces the confirmed meeting on its cells", () => {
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

    expect(cell(1).getAttribute("aria-label")).toContain(
      "Inside the confirmed meeting.",
    );
    expect(cell(2).getAttribute("aria-label")).toContain(
      "Inside the confirmed meeting.",
    );
    expect(cell(0).getAttribute("aria-label")).not.toContain("confirmed");
    expect(cell(3).getAttribute("aria-label")).not.toContain("confirmed");
    expect(cell(1).getAttribute("aria-label")).toContain(
      "Inside recommended time #1.",
    );
  });
});
