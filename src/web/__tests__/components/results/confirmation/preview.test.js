/**
 * @jest-environment jsdom
 */

import "@/__tests__/components/results/support/api-mocks";

import "@testing-library/jest-dom";

import { screen } from "@testing-library/react";
import {
  resetPanel,
  baseEvent,
  getToken,
  recommendation,
} from "@/__tests__/components/results/support/panel";
import { previewFinalMeeting, confirmFinalMeeting } from "@/lib/api/events";
import {
  previewEmail,
  emailDialog,
} from "@/__tests__/components/results/support/email";
import { render, fireEvent, within, waitFor } from "@testing-library/react";
import { FinalizeScalePanel } from "@/components/schedule/OrganizerScalePanels";
import userEvent from "@testing-library/user-event";
beforeEach(resetPanel);

test("finalize reviews the confirmation email for the meeting as it stands when Finalize is clicked", async () => {
  previewFinalMeeting.mockResolvedValue({
    attendance: { availableParticipantTotal: 3 },
    recipientCount: 3,
    email: previewEmail(),
    sample: { name: "Ada Lovelace", email: "ada@example.com" },
  });
  confirmFinalMeeting.mockResolvedValueOnce({
    event: { ...baseEvent, status: "finalized" },
    deliveryRequest: {
      id: "final-2",
      operation: "final_confirmation",
      delivery: { total: 3, pending: 3 },
    },
  });
  const setEvent = jest.fn();
  const onDeliveryRequest = jest.fn();
  render(
    <FinalizeScalePanel
      event={baseEvent}
      setEvent={setEvent}
      getToken={getToken}
      selection={recommendation}
      onDeliveryRequest={onDeliveryRequest}
    />,
  );
  const finalize = screen.getByRole("button", { name: "Finalize meeting" });
  // Finalize waits for the attendance, which is read without being asked.
  expect(finalize).toBeDisabled();
  expect(screen.getByRole("status")).toHaveTextContent("Reviewing attendance…");
  expect(await screen.findByText("3")).toBeInTheDocument();
  expect(screen.getByRole("status")).toHaveTextContent(
    "Attendance review is current for this candidate.",
  );
  expect(finalize).toBeEnabled();
  expect(previewFinalMeeting).toHaveBeenCalledTimes(1);
  // The time alone is what the attendance depends on: no location goes with it.
  expect(previewFinalMeeting).toHaveBeenLastCalledWith(
    baseEvent.code,
    {
      startsAt: recommendation.startsAt,
      endsAt: recommendation.endsAt,
      channel: recommendation.channel,
    },
    "token",
  );

  // The confirmation email is asked for at the click, so it shows the
  // location as typed by then.
  fireEvent.change(screen.getByLabelText("Location or meeting link"), {
    target: { value: "Room 9" },
  });
  await userEvent.click(finalize);
  const dialog = emailDialog("Finalize meeting");
  expect(previewFinalMeeting).toHaveBeenCalledTimes(2);
  expect(previewFinalMeeting).toHaveBeenLastCalledWith(
    baseEvent.code,
    {
      startsAt: recommendation.startsAt,
      endsAt: recommendation.endsAt,
      channel: recommendation.channel,
      location: "Room 9",
    },
    "token",
  );
  expect(dialog).toHaveTextContent(
    "3 invited people will receive the confirmation and a calendar invitation.",
  );
  expect(within(dialog).getByTitle("Email preview")).toHaveAttribute(
    "sandbox",
    "",
  );
  expect(dialog).toHaveTextContent("meeting.ics");
  expect(dialog).toHaveTextContent("Shown for Ada Lovelace.");
  await userEvent.click(
    within(dialog).getByRole("button", { name: "Continue" }),
  );
  expect(
    within(dialog).getByRole("heading", {
      name: "Finalize and email 3 people?",
    }),
  ).toHaveFocus();
  expect(dialog).toHaveTextContent(
    "Subject: Scale event is confirmed · 3 recipients",
  );
  await userEvent.click(
    within(dialog).getByRole("button", { name: "Finalize and send 3 emails" }),
  );
  await waitFor(() =>
    expect(confirmFinalMeeting).toHaveBeenCalledWith(
      baseEvent.code,
      expect.objectContaining({
        startsAt: recommendation.startsAt,
        location: "Room 9",
        expectedVersion: 4,
        idempotencyKey: "request-key",
      }),
      "token",
    ),
  );
  expect(onDeliveryRequest).toHaveBeenCalledWith(
    expect.objectContaining({ id: "final-2" }),
  );
  expect(
    await screen.findByText(
      "The meeting is finalized and calendar invitations are queued.",
    ),
  ).toBeInTheDocument();
});
