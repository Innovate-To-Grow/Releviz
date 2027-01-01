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
} from "@/__tests__/components/results/support/panel";
import { updateEventLifecycle } from "@/lib/api/events";
import { render, within, waitFor } from "@testing-library/react";
import { EventControls } from "@/components/schedule/OrganizerScalePanels";
import userEvent from "@testing-library/user-event";
beforeEach(resetPanel);

test("archiving says what it does to a live event's emails and asks first", async () => {
  const setEvent = jest.fn();
  updateEventLifecycle.mockResolvedValueOnce({
    event: { ...baseEvent, status: "archived", version: 5 },
  });
  render(
    <EventControls
      event={baseEvent}
      setEvent={setEvent}
      getToken={getToken}
      setDeliveryRequest={jest.fn()}
    />,
  );

  await userEvent.click(screen.getByRole("button", { name: "Archive event" }));
  let dialog = await screen.findByRole("dialog", {
    name: "Archive this event?",
  });
  expect(dialog).toHaveTextContent(
    "The event becomes read-only and moves to Archived on your dashboard. People can no longer respond.",
  );
  expect(dialog).toHaveTextContent(
    "Invitation and reminder emails still waiting to go out are canceled. Nobody is emailed about the change, and you can reactivate the event at any time.",
  );
  await userEvent.click(within(dialog).getByRole("button", { name: "Cancel" }));
  expect(updateEventLifecycle).not.toHaveBeenCalled();

  await userEvent.click(screen.getByRole("button", { name: "Archive event" }));
  dialog = await screen.findByRole("dialog", { name: "Archive this event?" });
  await userEvent.click(
    within(dialog).getByRole("button", { name: "Archive event" }),
  );
  await waitFor(() =>
    expect(updateEventLifecycle).toHaveBeenCalledWith(
      baseEvent.code,
      expect.objectContaining({ status: "archived", expectedVersion: 4 }),
      "token",
    ),
  );
  expect(setEvent).toHaveBeenCalledWith(
    expect.objectContaining({ status: "archived" }),
  );
});

test("archiving a finalized event leaves its confirmed meeting standing and says so", async () => {
  const setEvent = jest.fn();
  const setDeliveryRequest = jest.fn();
  const finalized = {
    ...baseEvent,
    status: "finalized",
    finalMeeting: { id: "final-1", active: true },
  };
  updateEventLifecycle.mockResolvedValueOnce({
    event: { ...finalized, status: "archived", version: 5 },
  });
  render(
    <EventControls
      event={finalized}
      setEvent={setEvent}
      getToken={getToken}
      setDeliveryRequest={setDeliveryRequest}
    />,
  );

  await userEvent.click(screen.getByRole("button", { name: "Archive event" }));
  const dialog = await screen.findByRole("dialog", {
    name: "Archive this event?",
  });
  expect(dialog).toHaveTextContent(
    "The confirmed meeting stays as it is and nobody is emailed. Reactivating the event later cancels it and emails the people it reached.",
  );
  // A finalized event was not collecting responses, so nothing is stopped.
  expect(dialog).not.toHaveTextContent("People can no longer respond.");
  expect(dialog).not.toHaveTextContent("still waiting to go out");
  await userEvent.click(
    within(dialog).getByRole("button", { name: "Archive event" }),
  );
  await waitFor(() =>
    expect(updateEventLifecycle).toHaveBeenCalledWith(
      baseEvent.code,
      expect.objectContaining({ status: "archived" }),
      "token",
    ),
  );
  expect(setDeliveryRequest).not.toHaveBeenCalled();
});

test("archiving a closed event without a meeting promises no email cancellations", async () => {
  render(
    <EventControls
      event={{ ...baseEvent, status: "closed" }}
      setEvent={jest.fn()}
      getToken={getToken}
      setDeliveryRequest={jest.fn()}
    />,
  );

  await userEvent.click(screen.getByRole("button", { name: "Archive event" }));
  const dialog = await screen.findByRole("dialog", {
    name: "Archive this event?",
  });
  expect(dialog).toHaveTextContent(
    "Nobody is emailed about the change, and you can reactivate the event at any time.",
  );
  expect(dialog).not.toHaveTextContent("People can no longer respond.");
  expect(dialog).not.toHaveTextContent("still waiting to go out");
});

test("an archived event with a confirmed meeting says the meeting still stands", () => {
  render(
    <EventControls
      event={{
        ...baseEvent,
        status: "archived",
        finalMeeting: { id: "final-1", active: true },
      }}
      setEvent={jest.fn()}
      getToken={getToken}
      setDeliveryRequest={jest.fn()}
    />,
  );

  expect(
    screen.getByText(
      "This event is archived. The confirmed meeting still stands.",
    ),
  ).toBeInTheDocument();
});
