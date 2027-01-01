/**
 * @jest-environment jsdom
 */

import "@/__tests__/components/results/support/api-mocks";

import "@testing-library/jest-dom";

import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { FinalizeScalePanel } from "@/components/schedule/OrganizerScalePanels";
import { confirmFinalMeeting, previewFinalMeeting } from "@/lib/api/events";
import {
  resetPanel,
  baseEvent,
  getToken,
  recommendation,
} from "@/__tests__/components/results/support/panel";
import { emailDialog } from "@/__tests__/components/results/support/email";

beforeEach(resetPanel);

test("finalize handles nested attendance, delivery progress, and confirmation errors", async () => {
  previewFinalMeeting.mockResolvedValue({
    finalMeeting: { attendance: { availableParticipantTotal: 4 } },
    recipientCount: 0,
    email: null,
    sample: null,
  });
  confirmFinalMeeting.mockResolvedValueOnce({
    event: { ...baseEvent, status: "finalized" },
    deliveryRequestId: "final-1",
    delivery: { recipientTotal: 4, pending: 4 },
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
  fireEvent.change(screen.getByLabelText("Location or meeting link"), {
    target: { value: "https://meet.example/scale" },
  });
  // The attendance is read as soon as the time is picked.
  expect(await screen.findByText("4")).toBeInTheDocument();
  await userEvent.click(
    screen.getByRole("button", { name: "Finalize meeting" }),
  );
  // Nobody was invited by email: finalizing is still allowed, and the
  // review says nobody is emailed.
  let dialog = emailDialog("Finalize meeting");
  expect(dialog).toHaveTextContent(
    "Nobody has been invited by email, so no confirmation emails will be sent.",
  );
  await userEvent.click(
    within(dialog).getByRole("button", { name: "Continue" }),
  );
  expect(
    within(dialog).getByRole("heading", {
      name: "Finalize without emailing anyone?",
    }),
  ).toHaveFocus();
  expect(dialog).toHaveTextContent("No emails will be sent.");
  expect(confirmFinalMeeting).not.toHaveBeenCalled();
  await userEvent.click(
    within(dialog).getByRole("button", { name: "Finalize meeting" }),
  );
  await waitFor(() => expect(setEvent).toHaveBeenCalled());
  expect(
    screen.queryByRole("dialog", { name: "Finalize meeting" }),
  ).not.toBeInTheDocument();
  expect(
    screen.getByText("The meeting is finalized. Nobody was emailed."),
  ).toBeInTheDocument();
  // Delivery progress is handed to the workspace banner, not drawn here.
  expect(onDeliveryRequest).toHaveBeenCalledWith({
    id: "final-1",
    operation: "final_confirmation",
    delivery: { recipientTotal: 4, pending: 4 },
  });
  expect(
    screen.queryByLabelText("Finalization delivery progress"),
  ).not.toBeInTheDocument();

  // A failed finalization stays on the confirmation with its error.
  confirmFinalMeeting
    .mockRejectedValueOnce(new Error("confirmation failed"))
    .mockRejectedValueOnce(new Error(""));
  await userEvent.click(
    screen.getByRole("button", { name: "Finalize meeting" }),
  );
  dialog = emailDialog("Finalize meeting");
  await userEvent.click(
    within(dialog).getByRole("button", { name: "Continue" }),
  );
  await userEvent.click(
    within(dialog).getByRole("button", { name: "Finalize meeting" }),
  );
  expect(await within(dialog).findByRole("alert")).toHaveTextContent(
    "confirmation failed",
  );
  await userEvent.click(
    within(dialog).getByRole("button", { name: "Finalize meeting" }),
  );
  expect(await within(dialog).findByRole("alert")).toHaveTextContent(
    "Unable to finalize this meeting.",
  );
  // The same finalization is retried, under the same key.
  expect(confirmFinalMeeting).toHaveBeenCalledTimes(3);
  expect(confirmFinalMeeting.mock.calls[2][1].idempotencyKey).toBe(
    confirmFinalMeeting.mock.calls[1][1].idempotencyKey,
  );
  await userEvent.click(within(dialog).getByRole("button", { name: "Back" }));
  await userEvent.click(within(dialog).getByRole("button", { name: "Cancel" }));
  expect(
    screen.queryByRole("dialog", { name: "Finalize meeting" }),
  ).not.toBeInTheDocument();
});
