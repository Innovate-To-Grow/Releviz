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
import { render, within } from "@testing-library/react";
import { EventControls } from "@/components/schedule/OrganizerScalePanels";
import userEvent from "@testing-library/user-event";
import { updateEventLifecycle } from "@/lib/api/events";
import { useState } from "react";
import { StatefulEventControls } from "@/__tests__/components/results/support/lifecycle";
beforeEach(resetPanel);

test("an active event past its deadline says nobody can respond and offers to change the deadline", async () => {
  const onEditDeadline = jest.fn();
  const { rerender } = render(
    <EventControls
      event={{ ...baseEvent, responseDeadline: "2020-01-01T00:00:00Z" }}
      setEvent={jest.fn()}
      getToken={getToken}
      setDeliveryRequest={jest.fn()}
      onEditDeadline={onEditDeadline}
    />,
  );

  const controls = screen.getByRole("region", { name: "Event controls" });
  const lifecycle = within(controls).getByText(
    "The response deadline has passed, so people can no longer respond.",
  );
  expect(lifecycle).toHaveAttribute("role", "status");
  expect(
    screen.queryByText("This event is active and accepting responses."),
  ).not.toBeInTheDocument();
  await userEvent.click(
    within(controls).getByRole("button", { name: "Change deadline" }),
  );
  expect(onEditDeadline).toHaveBeenCalledTimes(1);

  // Without a place to change it, the sentence stands on its own.
  rerender(
    <EventControls
      event={{ ...baseEvent, responseDeadline: "2020-01-01T00:00:00Z" }}
      setEvent={jest.fn()}
      getToken={getToken}
      setDeliveryRequest={jest.fn()}
    />,
  );
  expect(
    within(controls).queryByRole("button", { name: "Change deadline" }),
  ).not.toBeInTheDocument();
});

test("a deadline still ahead keeps the accepting-responses sentence", () => {
  render(
    <EventControls
      event={{
        ...baseEvent,
        responseDeadline: new Date(Date.now() + 86400000).toISOString(),
      }}
      setEvent={jest.fn()}
      getToken={getToken}
      setDeliveryRequest={jest.fn()}
      onEditDeadline={jest.fn()}
    />,
  );

  expect(
    screen.getByText("This event is active and accepting responses."),
  ).toBeInTheDocument();
  expect(
    screen.queryByRole("button", { name: "Change deadline" }),
  ).not.toBeInTheDocument();
});

test("reactivating past an old deadline says it was removed, until a new one is set", async () => {
  const onEditDeadline = jest.fn();
  updateEventLifecycle.mockResolvedValueOnce({
    event: {
      ...baseEvent,
      status: "active",
      version: 6,
      responseDeadline: null,
    },
  });
  function Harness() {
    const [event, setEvent] = useState({
      ...baseEvent,
      status: "closed",
      version: 5,
      responseDeadline: "2020-01-01T00:00:00Z",
    });
    return (
      <>
        <EventControls
          event={event}
          setEvent={setEvent}
          getToken={getToken}
          setDeliveryRequest={jest.fn()}
          onEditDeadline={onEditDeadline}
        />
        <button
          type="button"
          onClick={() =>
            setEvent((current) => ({
              ...current,
              responseDeadline: "2099-01-01T00:00:00Z",
            }))
          }
        >
          Set deadline elsewhere
        </button>
      </>
    );
  }
  render(<Harness />);

  await userEvent.click(
    screen.getByRole("button", { name: "Reactivate event" }),
  );
  expect(updateEventLifecycle).toHaveBeenCalledWith(
    baseEvent.code,
    expect.objectContaining({ status: "active", responseDeadline: null }),
    "token",
  );
  expect(
    await screen.findByText(
      "Responses are open again. The old deadline had passed, so it was removed.",
    ),
  ).toBeInTheDocument();
  await userEvent.click(
    screen.getByRole("button", { name: "Set a new deadline" }),
  );
  expect(onEditDeadline).toHaveBeenCalledTimes(1);

  // Once the event has a deadline again, the reminder goes away.
  await userEvent.click(
    screen.getByRole("button", { name: "Set deadline elsewhere" }),
  );
  expect(
    screen.queryByText(/The old deadline had passed/),
  ).not.toBeInTheDocument();
});

test("a reactivation that removed no deadline shows no notice", async () => {
  updateEventLifecycle.mockResolvedValueOnce({
    event: { ...baseEvent, status: "active", version: 6 },
  });
  render(
    <StatefulEventControls
      initialEvent={{ ...baseEvent, status: "closed", version: 5 }}
      getToken={getToken}
      setDeliveryRequest={jest.fn()}
      onEditDeadline={jest.fn()}
    />,
  );

  await userEvent.click(
    screen.getByRole("button", { name: "Reactivate event" }),
  );
  await screen.findByText("This event is active and accepting responses.");
  expect(
    screen.queryByText(/The old deadline had passed/),
  ).not.toBeInTheDocument();
});
