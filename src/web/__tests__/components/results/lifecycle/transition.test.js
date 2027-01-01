/**
 * @jest-environment jsdom
 */

import "@/__tests__/components/results/support/api-mocks";

import "@testing-library/jest-dom";

import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { EventControls } from "@/components/schedule/OrganizerScalePanels";
import { previewEventLifecycle, updateEventLifecycle } from "@/lib/api/events";
import {
  resetPanel,
  baseEvent,
  getToken,
} from "@/__tests__/components/results/support/panel";
import { previewEmail } from "@/__tests__/components/results/support/email";

beforeEach(resetPanel);

test("event controls close an active event without a reminders button", async () => {
  const setEvent = jest.fn();
  const setDeliveryRequest = jest.fn();
  updateEventLifecycle.mockResolvedValue({
    event: { ...baseEvent, status: "closed", version: 5 },
  });
  render(
    <EventControls
      event={baseEvent}
      setEvent={setEvent}
      getToken={getToken}
      setDeliveryRequest={setDeliveryRequest}
    />,
  );

  const controls = screen.getByRole("region", { name: "Event controls" });
  expect(
    within(controls).getByRole("heading", {
      level: 3,
      name: "Event controls",
    }),
  ).toHaveAttribute("id", "organizer-lifecycle-title");
  expect(within(controls).getByText("active")).toBeInTheDocument();
  expect(
    within(controls).getByRole("button", { name: "Archive event" }),
  ).toBeInTheDocument();

  // Reminders go out from the Participants section now.
  expect(
    within(controls).queryByRole("button", { name: "Queue reminders" }),
  ).not.toBeInTheDocument();
  await userEvent.click(
    within(controls).getByRole("button", { name: "Close responses" }),
  );
  // What closing does is put to the organizer first; declining changes
  // nothing.
  let dialog = await screen.findByRole("dialog", { name: "Close responses?" });
  expect(dialog).toHaveTextContent(
    "Nobody can submit or change a schedule while responses are closed",
  );
  expect(dialog).toHaveTextContent(
    "Invitation and reminder emails still waiting to go out are canceled and automatic reminders stop.",
  );
  await userEvent.click(within(dialog).getByRole("button", { name: "Cancel" }));
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  expect(updateEventLifecycle).not.toHaveBeenCalled();

  await userEvent.click(
    within(controls).getByRole("button", { name: "Close responses" }),
  );
  dialog = await screen.findByRole("dialog", { name: "Close responses?" });
  await userEvent.click(
    within(dialog).getByRole("button", { name: "Close responses" }),
  );
  await waitFor(() =>
    expect(updateEventLifecycle).toHaveBeenCalledWith(
      baseEvent.code,
      expect.objectContaining({ status: "closed", expectedVersion: 4 }),
      "token",
    ),
  );
  expect(setEvent).toHaveBeenCalledWith(
    expect.objectContaining({ status: "closed" }),
  );
  await waitFor(() =>
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument(),
  );
});

test("event controls reopen a finalized event, clear an expired deadline, and track cancellation", async () => {
  const setEvent = jest.fn();
  const setDeliveryRequest = jest.fn();
  previewEventLifecycle.mockResolvedValue({
    cancellation: {
      recipientCount: 9,
      email: previewEmail({ subject: "Scale event was canceled" }),
      sample: { name: "Ada Lovelace", email: "ada@example.com" },
    },
  });
  updateEventLifecycle.mockResolvedValue({
    event: { ...baseEvent, status: "active", version: 5 },
    cancellationDeliveryRequestId: "cancel-1",
    cancellationEnqueued: 9,
  });
  // Rendered without onReactivated: reopening must not require the callback.
  render(
    <EventControls
      event={{
        ...baseEvent,
        status: "finalized",
        responseDeadline: "2020-01-01T00:00:00Z",
      }}
      setEvent={setEvent}
      getToken={getToken}
      setDeliveryRequest={setDeliveryRequest}
    />,
  );

  await userEvent.click(
    screen.getByRole("button", { name: "Reactivate event" }),
  );
  // The cancellations are reviewed before anything changes.
  const dialog = await screen.findByRole("dialog", {
    name: "Reopen scheduling",
  });
  expect(previewEventLifecycle).toHaveBeenCalledWith(
    baseEvent.code,
    { status: "active", responseDeadline: null },
    "token",
  );
  expect(updateEventLifecycle).not.toHaveBeenCalled();
  expect(dialog).toHaveTextContent(
    "9 people who received the confirmation will be told the meeting is canceled.",
  );
  expect(dialog).toHaveTextContent("Scale event was canceled");
  expect(dialog).toHaveTextContent("Shown for Ada Lovelace.");
  await userEvent.click(
    within(dialog).getByRole("button", { name: "Continue" }),
  );
  expect(
    within(dialog).getByRole("heading", {
      name: "Reopen and email 9 people?",
    }),
  ).toHaveFocus();
  expect(updateEventLifecycle).not.toHaveBeenCalled();
  await userEvent.click(
    within(dialog).getByRole("button", { name: "Reopen and send 9 emails" }),
  );
  await waitFor(() =>
    expect(updateEventLifecycle).toHaveBeenCalledWith(
      baseEvent.code,
      expect.objectContaining({ status: "active", responseDeadline: null }),
      "token",
    ),
  );
  expect(
    screen.queryByRole("dialog", { name: "Reopen scheduling" }),
  ).not.toBeInTheDocument();
  expect(setDeliveryRequest).toHaveBeenCalledWith(
    expect.objectContaining({
      id: "cancel-1",
      operation: "final_cancellation",
      delivery: { total: 9, pending: 9 },
    }),
  );
});
