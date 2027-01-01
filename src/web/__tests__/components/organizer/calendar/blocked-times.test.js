/**
 * @jest-environment jsdom
 */

import "@/__tests__/components/organizer/support/workspace-mocks";

import "@testing-library/jest-dom";

import { resultsAreCurrent } from "@/__tests__/components/results/support/freshness";
import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { fetchEventResults, updateEvent } from "@/lib/api/events";
import { resetServer } from "@/__tests__/components/organizer/support/server";
import {
  mockCalendarWindowFlow,
  calendarEvent,
  calendarCell,
} from "@/__tests__/components/organizer/support/calendar";
import { StatefulWorkspace } from "@/__tests__/components/organizer/support/workspace";
import { event } from "@/__tests__/components/organizer/support/event";

describe("scaled organizer workspace", () => {
  beforeEach(resetServer);

  test("saving blocked times painted on the Time Table re-reads the results and clears the pick", async () => {
    mockCalendarWindowFlow();
    const nowSpy = jest
      .spyOn(Date, "now")
      .mockReturnValue(Date.parse("2026-08-01T00:00:00Z"));
    const savedEvent = {
      ...calendarEvent,
      version: 3,
      blockedSlots: { "date:2026-08-20": [3] },
      slotGroups: calendarEvent.slotGroups.map((group) => ({
        ...group,
        slots: group.slots.map((slot) => ({
          ...slot,
          blocked: slot.index === 3,
        })),
      })),
    };
    updateEvent.mockResolvedValue({ event: savedEvent, responsesReset: 0 });

    try {
      render(<StatefulWorkspace initialEvent={calendarEvent} />);
      await resultsAreCurrent();
      fetchEventResults.mockClear();
      const finalizeSection = () =>
        document.getElementById("organizer-finalize");
      const grid = () =>
        screen.getByRole("grid", { name: /^Meeting time calendar/ });
      const selectedBlock = () =>
        document.querySelector(".meeting-calendar__block--selected");

      await userEvent.click(calendarCell(1));
      expect(finalizeSection()).toHaveTextContent("Custom window");
      expect(finalizeSection()).toHaveAttribute("open");
      expect(selectedBlock()).not.toBeNull();

      // Opening Blocked times turns the calendar into the paint surface: the
      // pick's outline steps aside while the pick itself stays.
      const blockedTimes = document
        .getElementById("organizer-results")
        .querySelector("details.organizer-blocked-times");
      expect(blockedTimes).not.toHaveAttribute("open");
      expect(blockedTimes).toHaveTextContent("0 slots blocked");
      await userEvent.click(blockedTimes.querySelector("summary"));
      expect(blockedTimes).toHaveAttribute("open");
      expect(grid()).toHaveAccessibleName(/, marking blocked times$/);
      expect(selectedBlock()).toBeNull();
      expect(finalizeSection()).toHaveTextContent("Custom window");

      fireEvent.pointerDown(calendarCell(3), {
        button: 0,
        pointerId: 1,
        pointerType: "mouse",
      });
      expect(calendarCell(3)).toHaveAttribute("data-blocked-paint", "true");
      expect(finalizeSection()).toHaveTextContent("Custom window");
      // The tools sit in a bar under the calendar, not in the step.
      const paintBar = screen.getByRole("region", {
        name: "Blocked times tools",
      });
      expect(paintBar.previousElementSibling).toHaveClass("meeting-calendar");
      await userEvent.click(
        within(paintBar).getByRole("button", { name: "Save blocked times" }),
      );

      await waitFor(() =>
        expect(updateEvent).toHaveBeenCalledWith(
          event.code,
          { blockedSlots: { "date:2026-08-20": [3] }, expectedVersion: 2 },
          "token",
        ),
      );
      expect(
        await within(paintBar).findByText("Blocked times saved."),
      ).toBeInTheDocument();
      // The workspace stored the event, re-read the results, and dropped the
      // pick; the step stays open and keeps painting.
      await waitFor(() => expect(fetchEventResults).toHaveBeenCalledTimes(1));
      expect(calendarCell(3)).toHaveAttribute("data-blocked-paint", "true");
      expect(finalizeSection()).toHaveTextContent("No time selected yet");
      expect(finalizeSection()).toHaveAttribute("open");
      expect(blockedTimes).toHaveTextContent("1 slots blocked");
      expect(blockedTimes).toHaveAttribute("open");

      // Closing the step hands the calendar back: the saved block is greyed.
      await userEvent.click(blockedTimes.querySelector("summary"));
      expect(blockedTimes).not.toHaveAttribute("open");
      expect(grid().getAttribute("aria-label")).not.toMatch(
        /marking blocked times/,
      );
      expect(grid().querySelector("[data-blocked-paint]")).toBeNull();
      expect(calendarCell(3)).toHaveAttribute("data-blocked-slot", "true");
      expect(calendarCell(3)).toHaveAttribute("aria-disabled", "true");
    } finally {
      nowSpy.mockRestore();
    }
  });
});
