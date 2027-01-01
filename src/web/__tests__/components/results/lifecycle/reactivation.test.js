/**
 * @jest-environment jsdom
 */

import "@/__tests__/components/results/support/api-mocks";

import "@testing-library/jest-dom";

import { within } from "@testing-library/react";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { EventControls } from "@/components/schedule/OrganizerScalePanels";
import { previewEventLifecycle, updateEventLifecycle } from "@/lib/api/events";
import {
  resetPanel,
  baseEvent,
  getToken,
} from "@/__tests__/components/results/support/panel";

beforeEach(resetPanel);

test("event controls report a reactivation once the reopened event is stored", async () => {
  const setEvent = jest.fn();
  const onReactivated = jest.fn();
  // A preview without cancellation details means nobody is told.
  previewEventLifecycle.mockResolvedValueOnce({});
  updateEventLifecycle.mockResolvedValueOnce({
    event: { ...baseEvent, status: "active", version: 5 },
  });
  render(
    <EventControls
      event={{ ...baseEvent, status: "finalized" }}
      setEvent={setEvent}
      getToken={getToken}
      setDeliveryRequest={jest.fn()}
      onReactivated={onReactivated}
    />,
  );

  await userEvent.click(
    screen.getByRole("button", { name: "Reactivate event" }),
  );

  await waitFor(() => expect(onReactivated).toHaveBeenCalledTimes(1));
  expect(setEvent).toHaveBeenCalledTimes(1);
  expect(setEvent.mock.invocationCallOrder[0]).toBeLessThan(
    onReactivated.mock.invocationCallOrder[0],
  );
});

test("closing responses does not report a reactivation", async () => {
  const setEvent = jest.fn();
  const onReactivated = jest.fn();
  updateEventLifecycle.mockResolvedValueOnce({
    event: { ...baseEvent, status: "closed", version: 5 },
  });
  render(
    <EventControls
      event={baseEvent}
      setEvent={setEvent}
      getToken={getToken}
      setDeliveryRequest={jest.fn()}
      onReactivated={onReactivated}
    />,
  );

  await userEvent.click(
    screen.getByRole("button", { name: "Close responses" }),
  );
  await userEvent.click(
    within(
      await screen.findByRole("dialog", { name: "Close responses?" }),
    ).getByRole("button", { name: "Close responses" }),
  );

  await waitFor(() =>
    expect(setEvent).toHaveBeenCalledWith(
      expect.objectContaining({ status: "closed" }),
    ),
  );
  expect(onReactivated).not.toHaveBeenCalled();
});

test("a rejected reactivation shows the error and reports nothing", async () => {
  const setEvent = jest.fn();
  const onReactivated = jest.fn();
  updateEventLifecycle.mockRejectedValueOnce(new Error("cannot reactivate"));
  render(
    <EventControls
      event={{ ...baseEvent, status: "closed" }}
      setEvent={setEvent}
      getToken={getToken}
      setDeliveryRequest={jest.fn()}
      onReactivated={onReactivated}
    />,
  );

  await userEvent.click(
    screen.getByRole("button", { name: "Reactivate event" }),
  );

  expect(await screen.findByRole("alert")).toHaveTextContent(
    "cannot reactivate",
  );
  expect(setEvent).not.toHaveBeenCalled();
  expect(onReactivated).not.toHaveBeenCalled();
  // The summary still describes the unchanged event.
  expect(screen.getByText("Responses are now closed.")).toBeInTheDocument();
});
