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
import { EventControls } from "@/components/schedule/OrganizerScalePanels";
import { previewEventLifecycle, updateEventLifecycle } from "@/lib/api/events";
import {
  resetPanel,
  baseEvent,
  getToken,
} from "@/__tests__/components/results/support/panel";
import { previewEmail } from "@/__tests__/components/results/support/email";

beforeEach(resetPanel);

test("event controls keep a finalized event as it is until the reopening is confirmed", async () => {
  const setEvent = jest.fn();
  const onReactivated = jest.fn();
  previewEventLifecycle
    .mockRejectedValueOnce(new Error("Cannot transition an event."))
    .mockRejectedValueOnce(new Error(""))
    .mockResolvedValue({
      cancellation: {
        recipientCount: 1,
        email: previewEmail(),
        sample: { name: "", email: "ada@example.com" },
      },
    });
  updateEventLifecycle
    .mockRejectedValueOnce(new Error("The event changed in another session."))
    .mockRejectedValueOnce(new Error(""));
  render(
    <EventControls
      event={{ ...baseEvent, status: "finalized" }}
      setEvent={setEvent}
      getToken={getToken}
      setDeliveryRequest={jest.fn()}
      onReactivated={onReactivated}
    />,
  );
  const reactivate = screen.getByRole("button", { name: "Reactivate event" });

  // A refused or failed preview is reported in the controls.
  await userEvent.click(reactivate);
  expect(await screen.findByRole("alert")).toHaveTextContent(
    "Cannot transition an event.",
  );
  await userEvent.click(reactivate);
  expect(await screen.findByRole("alert")).toHaveTextContent(
    "Unable to check who would be told the meeting is canceled.",
  );
  expect(previewEventLifecycle).toHaveBeenLastCalledWith(
    baseEvent.code,
    { status: "active", responseDeadline: undefined },
    "token",
  );

  // Closing the review changes nothing.
  await userEvent.click(reactivate);
  let dialog = await screen.findByRole("dialog", {
    name: "Reopen scheduling",
  });
  expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  expect(dialog).toHaveTextContent(
    "1 person who received the confirmation will be told the meeting is canceled.",
  );
  expect(dialog).toHaveTextContent("Shown for ada@example.com.");
  fireEvent.keyDown(document, { key: "Escape" });
  expect(
    screen.queryByRole("dialog", { name: "Reopen scheduling" }),
  ).not.toBeInTheDocument();
  expect(updateEventLifecycle).not.toHaveBeenCalled();

  // A failed reopening stays on the confirmation with its error.
  await userEvent.click(reactivate);
  dialog = await screen.findByRole("dialog", { name: "Reopen scheduling" });
  await userEvent.click(
    within(dialog).getByRole("button", { name: "Continue" }),
  );
  expect(
    within(dialog).getByRole("heading", { name: "Reopen and email 1 person?" }),
  ).toBeInTheDocument();
  await userEvent.click(
    within(dialog).getByRole("button", { name: "Reopen and send 1 email" }),
  );
  expect(await within(dialog).findByRole("alert")).toHaveTextContent(
    "The event changed in another session.",
  );
  await userEvent.click(
    within(dialog).getByRole("button", { name: "Reopen and send 1 email" }),
  );
  expect(await within(dialog).findByRole("alert")).toHaveTextContent(
    "Unable to reopen scheduling.",
  );
  expect(setEvent).not.toHaveBeenCalled();
  expect(onReactivated).not.toHaveBeenCalled();
});

test("event controls reopen a finalized event at once when nobody is told of a cancellation", async () => {
  const setEvent = jest.fn();
  previewEventLifecycle.mockResolvedValue({
    cancellation: { recipientCount: 0, email: null, sample: null },
  });
  updateEventLifecycle.mockResolvedValue({
    event: { ...baseEvent, status: "active", version: 5 },
  });
  render(
    <EventControls
      event={{ ...baseEvent, status: "finalized" }}
      setEvent={setEvent}
      getToken={getToken}
      setDeliveryRequest={jest.fn()}
    />,
  );
  await userEvent.click(
    screen.getByRole("button", { name: "Reactivate event" }),
  );
  await waitFor(() =>
    expect(setEvent).toHaveBeenCalledWith(
      expect.objectContaining({ status: "active" }),
    ),
  );
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
});
