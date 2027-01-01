/**
 * @jest-environment jsdom
 */

import "@/__tests__/components/organizer/support/workspace-mocks";

import "@testing-library/jest-dom";

import { resultsAreCurrent } from "@/__tests__/components/results/support/freshness";
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { confirmFinalMeeting, previewFinalMeeting } from "@/lib/api/events";
import { resetServer } from "@/__tests__/components/organizer/support/server";
import {
  mockCalendarWindowFlow,
  calendarEvent,
  calendarCell,
  finalizeThroughReview,
} from "@/__tests__/components/organizer/support/calendar";
import { renderView } from "@/__tests__/components/organizer/support/workspace";
import { event } from "@/__tests__/components/organizer/support/event";

describe("scaled organizer workspace", () => {
  beforeEach(resetServer);

  test("picks a custom window on the calendar and finalizes it", async () => {
    mockCalendarWindowFlow();
    const nowSpy = jest
      .spyOn(Date, "now")
      .mockReturnValue(Date.parse("2026-08-01T00:00:00Z"));

    try {
      const setEvent = jest.fn();
      renderView(setEvent, calendarEvent);
      await resultsAreCurrent();

      // The step re-keys on every new selection, so query it fresh.
      const finalizeSection = () =>
        document.getElementById("organizer-finalize");
      expect(finalizeSection()).toHaveTextContent("No time selected yet");
      expect(screen.queryByText("Custom window")).not.toBeInTheDocument();

      const cell = calendarCell(1);
      expect(cell).toHaveAttribute("data-state", "startable");
      expect(cell).not.toHaveAttribute("aria-disabled");
      await userEvent.click(cell);

      expect(finalizeSection()).toHaveTextContent("Custom window");
      expect(finalizeSection()).toHaveTextContent("In person");
      expect(finalizeSection()).toHaveTextContent(/9:30/);
      // The estimate is the lowest per-slot share across slots 1 and 2.
      expect(finalizeSection()).toHaveTextContent(
        "Up to 50% weighted · 60% unweighted across this window (its lowest slot; people must be free for all of it).",
      );
      expect(finalizeSection()).toHaveAttribute("open");
      expect(screen.getByRole("heading", { name: "Finalize" })).toHaveFocus();
      expect(HTMLElement.prototype.scrollIntoView).toHaveBeenCalledWith({
        behavior: "smooth",
        block: "nearest",
      });
      expect(cell).toHaveAttribute("aria-selected", "true");
      expect(calendarCell(2)).toHaveAttribute("aria-selected", "true");
      expect(calendarCell(0)).not.toHaveAttribute("aria-selected");

      // The attendance is read as soon as the window is picked.
      await waitFor(() =>
        expect(previewFinalMeeting).toHaveBeenCalledWith(
          event.code,
          {
            startsAt: "2026-08-20T09:30:00Z",
            endsAt: "2026-08-20T10:30:00Z",
            channel: "inperson",
          },
          "token",
        ),
      );
      expect(
        await screen.findByRole("group", { name: "Attendance review" }),
      ).toBeInTheDocument();

      // Nobody was invited by email: finalizing goes ahead without email.
      // The email is asked for with the location as it stands at the click.
      await finalizeThroughReview();
      expect(previewFinalMeeting).toHaveBeenLastCalledWith(
        event.code,
        {
          startsAt: "2026-08-20T09:30:00Z",
          endsAt: "2026-08-20T10:30:00Z",
          channel: "inperson",
          location: "Room 1",
        },
        "token",
      );
      await waitFor(() =>
        expect(confirmFinalMeeting).toHaveBeenCalledWith(
          event.code,
          expect.objectContaining({
            startsAt: "2026-08-20T09:30:00Z",
            endsAt: "2026-08-20T10:30:00Z",
            channel: "inperson",
            expectedVersion: 2,
            idempotencyKey: "request-key",
          }),
          "token",
        ),
      );
      expect(setEvent).toHaveBeenCalledWith(
        expect.objectContaining({ status: "finalized" }),
      );
    } finally {
      nowSpy.mockRestore();
    }
  });
});
