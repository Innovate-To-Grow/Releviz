import { waitFor } from "@testing-library/react";
import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import {
  confirmFinalMeeting,
  fetchEventResults,
  previewFinalMeeting,
} from "@/lib/api/events";
import { event } from "@/__tests__/components/organizer/support/event";

// Four 30-minute slots on one date; a 60-minute meeting spans two of them.

export const calendarEvent = {
  ...event,
  slotCount: 4,
  meetingDurationMinutes: 60,
  slotGroups: [
    {
      key: "date:2026-08-20",
      label: "2026-08-20",
      date: "2026-08-20",
      slots: [
        ["09:00", "09:30"],
        ["09:30", "10:00"],
        ["10:00", "10:30"],
        ["10:30", "11:00"],
      ].map(([localStart, localEnd], index) => ({
        index,
        localStart,
        localEnd,
        startDayOffset: 0,
        endDayOffset: 0,
        startsAt: `2026-08-20T${localStart}:00Z`,
        endsAt: `2026-08-20T${localEnd}:00Z`,
      })),
    },
  ],
};

// Results, review, and confirmation replies for picking slots 1-2 of
// `calendarEvent` on the calendar and finalizing them.

export function mockCalendarWindowFlow() {
  fetchEventResults.mockResolvedValue({
    status: "fresh",
    requestedRevision: 3,
    computedRevision: 3,
    generatedAt: "2026-08-01T00:00:00Z",
    results: {
      countedResponseTotal: 4,
      channels: {
        inperson: {
          weighted: [0.75, 0.5, 1, 0.25],
          unweighted: [0.7, 0.6, 0.9, 0.3],
        },
      },
      recommendations: [],
    },
  });
  previewFinalMeeting.mockResolvedValue({
    attendance: {
      availableParticipantTotal: 2,
      partialParticipantTotal: 1,
      unavailableParticipantTotal: 1,
      unansweredParticipantTotal: 0,
      excludedParticipantTotal: 0,
    },
    recipientCount: 0,
    email: null,
    sample: null,
  });
  confirmFinalMeeting.mockResolvedValue({
    event: {
      ...calendarEvent,
      status: "finalized",
      version: 3,
      finalMeeting: {
        startsAt: "2026-08-20T09:30:00Z",
        endsAt: "2026-08-20T10:30:00Z",
        channel: "inperson",
        location: "Room 1",
      },
    },
    finalMeeting: { attendance: { availableParticipantTotal: 2 } },
    deliveryRequest: null,
  });
}

// The Time Table's blocked-times editor also renders `data-cell-idx` cells,
// so calendar cells are looked up inside the meeting calendar's grid.
// The recommended times sit inside the Finalize step: open Finalize first
// when it is closed, then toggle the list through its own summary.

export async function toggleRecommendedTimes() {
  const finalize = document.getElementById("organizer-finalize");
  if (!finalize.open)
    await userEvent.click(finalize.querySelector(":scope > summary"));
  await userEvent.click(
    document.querySelector("#organizer-recommended-times > summary"),
  );
}

export function calendarCell(index) {
  return screen
    .getByRole("grid", { name: /^Meeting time calendar/ })
    .querySelector(`[data-cell-idx="${index}"]`);
}

// Finalizes through the email review: Finalize meeting opens it, Continue
// reaches the second confirmation, and `sendLabel` confirms.

export async function finalizeThroughReview(sendLabel = "Finalize meeting") {
  // The attendance is read as soon as a time is picked; Finalize waits for it.
  await waitFor(() =>
    expect(
      screen.getByRole("button", { name: "Finalize meeting" }),
    ).toBeEnabled(),
  );
  await userEvent.click(
    screen.getByRole("button", { name: "Finalize meeting" }),
  );
  const review = await screen.findByRole("dialog", {
    name: "Finalize meeting",
  });
  await userEvent.click(
    within(review).getByRole("button", { name: "Continue" }),
  );
  await userEvent.click(
    within(review).getByRole("button", { name: sendLabel }),
  );
}
