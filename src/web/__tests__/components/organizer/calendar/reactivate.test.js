/**
 * @jest-environment jsdom
 */

import "@/__tests__/components/organizer/support/workspace-mocks";

import "@testing-library/jest-dom";

import { resultsAreCurrent } from "@/__tests__/components/results/support/freshness";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { previewEventLifecycle, updateEventLifecycle } from "@/lib/api/events";
import { resetServer } from "@/__tests__/components/organizer/support/server";
import {
  mockCalendarWindowFlow,
  calendarEvent,
  calendarCell,
  finalizeThroughReview,
} from "@/__tests__/components/organizer/support/calendar";
import { StatefulWorkspace } from "@/__tests__/components/organizer/support/workspace";
import { event } from "@/__tests__/components/organizer/support/event";

describe("scaled organizer workspace", () => {
  beforeEach(resetServer);

  test("reactivating a finalized event clears the previously chosen window", async () => {
    mockCalendarWindowFlow();
    previewEventLifecycle.mockResolvedValue({
      cancellation: {
        recipientCount: 2,
        email: {
          from: "noreply@releviz.local",
          replyTo: "",
          to: "Ada Faculty <ada@example.com>",
          subject: "Big event was canceled",
          html: "<!doctype html><p>Canceled</p>",
          text: "Canceled",
          attachments: ["meeting.ics"],
        },
        sample: { name: "Ada Faculty", email: "ada@example.com" },
      },
    });
    updateEventLifecycle.mockResolvedValue({
      event: {
        ...calendarEvent,
        status: "active",
        version: 4,
        finalMeeting: null,
      },
      cancellationDeliveryRequestId: "cancel-1",
      cancellationEnqueued: 2,
    });
    const nowSpy = jest
      .spyOn(Date, "now")
      .mockReturnValue(Date.parse("2026-08-01T00:00:00Z"));

    try {
      render(<StatefulWorkspace initialEvent={calendarEvent} />);
      await resultsAreCurrent();
      const finalizeSection = () =>
        document.getElementById("organizer-finalize");
      const headerStatus = () =>
        screen.getByTestId("organizer-header-event-status");

      await userEvent.click(calendarCell(1));
      expect(finalizeSection()).toHaveTextContent("Custom window");
      await screen.findByRole("group", { name: "Attendance review" });
      await finalizeThroughReview();
      await waitFor(() =>
        expect(headerStatus()).toHaveTextContent("finalized"),
      );
      expect(finalizeSection()).toHaveTextContent("Download calendar (.ics)");
      // The finalizing button left with the review: focus lands on the
      // confirmed meeting's Download, not on the page.
      expect(
        screen.getByRole("button", { name: "Download calendar (.ics)" }),
      ).toHaveFocus();
      // Picking is locked: no lists in Finalize, and the calendar draws the
      // confirmed meeting alone and ignores clicks.
      expect(document.getElementById("organizer-recommended-times")).toBeNull();
      expect(document.getElementById("organizer-other-times")).toBeNull();
      expect(
        document.querySelector(".meeting-calendar__block--selected"),
      ).toBeNull();
      expect(
        document.querySelector(".meeting-calendar__block--confirmed"),
      ).toHaveTextContent("Confirmed");
      await userEvent.click(calendarCell(0));
      expect(calendarCell(0)).not.toHaveAttribute("aria-selected");
      expect(finalizeSection()).toHaveTextContent("Download calendar (.ics)");
      expect(
        screen.getByText(
          "The meeting is finalized. Reactivate the event to collect new responses.",
        ),
      ).toBeInTheDocument();

      // Reopening tells the confirmation's recipients the meeting is
      // canceled, so their email is reviewed first.
      await userEvent.click(
        screen.getByRole("button", { name: "Reactivate event" }),
      );
      const review = await screen.findByRole("dialog", {
        name: "Reopen scheduling",
      });
      expect(previewEventLifecycle).toHaveBeenCalledWith(
        event.code,
        { status: "active", responseDeadline: calendarEvent.responseDeadline },
        "token",
      );
      expect(review).toHaveTextContent(
        "2 people who received the confirmation will be told the meeting is canceled.",
      );
      expect(updateEventLifecycle).not.toHaveBeenCalled();
      await userEvent.click(
        within(review).getByRole("button", { name: "Continue" }),
      );
      await userEvent.click(
        within(review).getByRole("button", {
          name: "Reopen and send 2 emails",
        }),
      );

      await waitFor(() =>
        expect(updateEventLifecycle).toHaveBeenCalledWith(
          event.code,
          expect.objectContaining({ status: "active", expectedVersion: 3 }),
          "token",
        ),
      );
      await waitFor(() => expect(headerStatus()).toHaveTextContent("active"));
      expect(
        await screen.findByLabelText("Event delivery progress"),
      ).toHaveTextContent("Final cancellation delivery");
      // The old pick is gone: the step is back to its empty state, and stays
      // open rather than folding away under the organizer.
      expect(finalizeSection()).toHaveTextContent("No time selected yet");
      expect(finalizeSection()).toHaveAttribute("open");
      // Nothing is recommended in this snapshot, so the prompt points at the
      // calendar and Other times only.
      expect(finalizeSection()).toHaveTextContent(
        "Pick a time on the calendar, or choose one under Other times above.",
      );
      expect(screen.queryByText("Custom window")).not.toBeInTheDocument();
      expect(screen.queryByText(/Recommended #/)).not.toBeInTheDocument();
      expect(calendarCell(1)).not.toHaveAttribute("aria-selected");
      // Picking is back: the lists return (closed) and a click picks again.
      expect(
        document.getElementById("organizer-other-times"),
      ).not.toHaveAttribute("open");
      await userEvent.click(calendarCell(0));
      expect(finalizeSection()).toHaveTextContent("Custom window");
      expect(
        screen.getAllByText("This event is active and accepting responses."),
      ).toHaveLength(1);
    } finally {
      nowSpy.mockRestore();
    }
  });
});
