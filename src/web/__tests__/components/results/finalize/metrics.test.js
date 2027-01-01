/**
 * @jest-environment jsdom
 */

import "@/__tests__/components/results/support/api-mocks";

import "@testing-library/jest-dom";

import { waitFor } from "@testing-library/react";
import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { previewFinalMeeting } from "@/lib/api/events";
import { resetPanel } from "@/__tests__/components/results/support/panel";
import {
  renderFinalize,
  calendarSelection,
} from "@/__tests__/components/results/fixtures/selection";

beforeEach(resetPanel);

test("finalize shows exact ranked metrics and the rescheduled note", () => {
  renderFinalize({
    ...calendarSelection,
    rescheduled: true,
    metrics: {
      exact: true,
      weighted: 0.75,
      unweighted: 0.7,
      rank: 2,
      fullyAvailableParticipantTotal: 5,
    },
  });

  expect(screen.getByText("Recommended #2")).toBeInTheDocument();
  expect(screen.queryByText("Custom window")).not.toBeInTheDocument();
  expect(
    screen.getByText("75% weighted · 70% unweighted · 5 fully available"),
  ).toBeInTheDocument();
  expect(screen.queryByText(/Up to/)).not.toBeInTheDocument();
  expect(
    screen.getByText(
      "The suggested date has passed; this uses the next occurrence.",
    ),
  ).toBeInTheDocument();
});

test("finalize explains when a window has no counted responses", async () => {
  previewFinalMeeting.mockResolvedValue({
    attendance: { availableParticipantTotal: 0 },
    recipientCount: 0,
  });
  renderFinalize({
    ...calendarSelection,
    metrics: { exact: false, weighted: null, unweighted: null },
  });

  expect(
    screen.getByText("No responses have been counted yet."),
  ).toBeInTheDocument();
  expect(screen.queryByText(/Up to/)).not.toBeInTheDocument();
  expect(screen.queryByText(/weighted/)).not.toBeInTheDocument();
  expect(screen.getByText("Custom window")).toBeInTheDocument();
  // The organizer may still finalize: the attendance is read like any other.
  await screen.findByRole("group", { name: "Attendance review" });
  expect(
    screen.getByRole("button", { name: "Finalize meeting" }),
  ).toBeEnabled();
});

test("finalize lists partial and unavailable counts and reports review failures", async () => {
  previewFinalMeeting
    .mockRejectedValueOnce(new Error("review unavailable"))
    .mockRejectedValueOnce(new Error(""))
    .mockResolvedValueOnce({ attendance: { availableParticipantTotal: 2 } });
  renderFinalize({
    ...calendarSelection,
    metrics: {
      exact: true,
      weighted: 0.6,
      unweighted: 0.5,
      rank: 3,
      fullyAvailableParticipantTotal: 4,
      partiallyAvailableParticipantTotal: 2,
      unavailableParticipantTotal: 1,
    },
  });
  expect(
    screen.getByText(
      "60% weighted · 50% unweighted · 4 fully available · 2 partially available · 1 unavailable",
    ),
  ).toBeInTheDocument();
  expect(await screen.findByRole("alert")).toHaveTextContent(
    "review unavailable",
  );
  // Finalize needs the attendance it would be confirming.
  expect(
    screen.getByRole("button", { name: "Finalize meeting" }),
  ).toBeDisabled();
  expect(
    screen.queryByRole("group", { name: "Attendance review" }),
  ).not.toBeInTheDocument();

  await userEvent.click(screen.getByRole("button", { name: "Try again" }));
  await waitFor(() =>
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Unable to review this meeting time.",
    ),
  );

  await userEvent.click(screen.getByRole("button", { name: "Try again" }));
  expect(
    await screen.findByRole("group", { name: "Attendance review" }),
  ).toBeInTheDocument();
  expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  expect(
    screen.getByRole("button", { name: "Finalize meeting" }),
  ).toBeEnabled();
  expect(previewFinalMeeting).toHaveBeenCalledTimes(3);
});
