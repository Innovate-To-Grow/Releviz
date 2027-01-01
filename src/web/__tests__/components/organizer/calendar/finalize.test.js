/**
 * @jest-environment jsdom
 */

import "@/__tests__/components/organizer/support/workspace-mocks";

import "@testing-library/jest-dom";

import { resultsAreCurrent } from "@/__tests__/components/results/support/freshness";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { confirmFinalMeeting, previewFinalMeeting } from "@/lib/api/events";
import { resetServer } from "@/__tests__/components/organizer/support/server";
import { event } from "@/__tests__/components/organizer/support/event";
import { renderView } from "@/__tests__/components/organizer/support/workspace";
import { toggleRecommendedTimes } from "@/__tests__/components/organizer/support/calendar";

describe("scaled organizer workspace", () => {
  beforeEach(resetServer);

  test("shows snapshot freshness and finalizes a chosen continuous recommendation", async () => {
    previewFinalMeeting.mockResolvedValue({
      attendance: {
        availableParticipantTotal: 700,
        partialParticipantTotal: 100,
        unavailableParticipantTotal: 50,
        unansweredParticipantTotal: 150,
        excludedParticipantTotal: 0,
      },
      recipientCount: 2,
      email: {
        from: "noreply@releviz.local",
        replyTo: "",
        to: "Ada Faculty <ada@example.com>",
        subject: "Big event is confirmed",
        html: "<!doctype html><p>See you Thursday</p>",
        text: "See you Thursday",
        attachments: ["meeting.ics"],
      },
      sample: { name: "Ada Faculty", email: "ada@example.com" },
    });
    confirmFinalMeeting.mockResolvedValue({
      event: {
        ...event,
        status: "finalized",
        version: 3,
        finalMeeting: {
          startsAt: "2026-08-20T09:00:00Z",
          endsAt: "2026-08-20T10:00:00Z",
          channel: "inperson",
          location: "Room 1",
        },
      },
      finalMeeting: { attendance: { availableParticipantTotal: 700 } },
      deliveryRequest: {
        id: "final-9",
        operation: "final_confirmation",
        delivery: { total: 2, pending: 2 },
      },
    });
    const setEvent = jest.fn();
    renderView(setEvent, { ...event, status: "active" });
    await resultsAreCurrent(3);
    await toggleRecommendedTimes();
    await userEvent.click(
      screen.getByRole("button", { name: /choose this time/i }),
    );
    expect(document.getElementById("organizer-finalize")).toHaveTextContent(
      "Thursday 9:00 AM",
    );
    // The chosen recommendation lives in the Finalize step: the step and
    // the list stay open, and the chip keeps focus.
    expect(document.getElementById("organizer-finalize")).toHaveAttribute(
      "open",
    );
    expect(
      document.getElementById("organizer-recommended-times"),
    ).toHaveAttribute("open");
    const chosen = screen.getByRole("button", { name: /selected time/i });
    expect(chosen).toBeVisible();
    expect(chosen).toHaveFocus();
    // The attendance is read as soon as the time is picked.
    expect(await screen.findByText("700")).toBeInTheDocument();
    await userEvent.click(
      await screen.findByRole("button", { name: "Finalize meeting" }),
    );
    // The confirmation email is reviewed before anything is finalized.
    const review = await screen.findByRole("dialog", {
      name: "Finalize meeting",
    });
    expect(review).toHaveTextContent(
      "2 invited people will receive the confirmation and a calendar invitation.",
    );
    expect(review).toHaveTextContent("Big event is confirmed");
    expect(confirmFinalMeeting).not.toHaveBeenCalled();
    await userEvent.click(
      within(review).getByRole("button", { name: "Continue" }),
    );
    await userEvent.click(
      within(review).getByRole("button", {
        name: "Finalize and send 2 emails",
      }),
    );

    await waitFor(() =>
      expect(confirmFinalMeeting).toHaveBeenCalledWith(
        event.code,
        expect.objectContaining({
          startsAt: "2026-08-20T09:00:00Z",
          endsAt: "2026-08-20T10:00:00Z",
          expectedVersion: 2,
          idempotencyKey: "request-key",
        }),
        "token",
      ),
    );
    expect(setEvent).toHaveBeenCalledWith(
      expect.objectContaining({ status: "finalized" }),
    );
    // Invitation delivery shows in the workspace banner like every other run.
    const banner = await screen.findByLabelText("Event delivery progress");
    expect(banner).toHaveTextContent("Final confirmation delivery");
    expect(banner).toHaveTextContent("2 queued");
    expect(
      screen.queryByLabelText("Finalization delivery progress"),
    ).not.toBeInTheDocument();
  });
});
