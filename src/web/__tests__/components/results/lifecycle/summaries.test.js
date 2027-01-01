/**
 * @jest-environment jsdom
 */

import "@/__tests__/components/results/support/api-mocks";

import "@testing-library/jest-dom";

import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { EventControls } from "@/components/schedule/OrganizerScalePanels";
import { updateEventLifecycle } from "@/lib/api/events";
import {
  resetPanel,
  baseEvent,
  getToken,
} from "@/__tests__/components/results/support/panel";
import {
  LIFECYCLE_SUMMARIES,
  StatefulEventControls,
} from "@/__tests__/components/results/support/lifecycle";

beforeEach(resetPanel);

test("event controls surface lifecycle errors", async () => {
  const setEvent = jest.fn();
  updateEventLifecycle.mockRejectedValueOnce(new Error("cannot archive"));
  render(
    <EventControls
      event={baseEvent}
      setEvent={setEvent}
      getToken={getToken}
      setDeliveryRequest={jest.fn()}
    />,
  );
  await userEvent.click(screen.getByRole("button", { name: "Archive event" }));
  await userEvent.click(
    within(
      await screen.findByRole("dialog", { name: "Archive this event?" }),
    ).getByRole("button", { name: "Archive event" }),
  );
  expect(await screen.findByRole("alert")).toHaveTextContent("cannot archive");
  // The failure is reported where the buttons are, not behind the dialog.
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
});

test.each(Object.entries(LIFECYCLE_SUMMARIES))(
  "event controls summarize a %s event from first paint",
  (status, summary) => {
    render(
      <EventControls
        event={{ ...baseEvent, status }}
        setEvent={jest.fn()}
        getToken={getToken}
        setDeliveryRequest={jest.fn()}
      />,
    );

    const controls = screen.getByRole("region", { name: "Event controls" });
    const lifecycle = within(controls).getByText(summary);
    expect(lifecycle).toHaveAttribute("role", "status");
    expect(lifecycle).toHaveClass("organizer-event-controls__lifecycle");
    expect(within(controls).getAllByRole("status")).toEqual([lifecycle]);
  },
);

test.each([
  ["an unknown", "draft"],
  ["a missing", undefined],
])(
  "event controls show no lifecycle summary for %s status",
  (_label, status) => {
    render(
      <EventControls
        event={{ ...baseEvent, status }}
        setEvent={jest.fn()}
        getToken={getToken}
        setDeliveryRequest={jest.fn()}
      />,
    );

    const controls = screen.getByRole("region", { name: "Event controls" });
    expect(
      controls.querySelector(".organizer-event-controls__lifecycle"),
    ).toBeNull();
    expect(within(controls).queryByRole("status")).not.toBeInTheDocument();
  },
);

test("reactivating swaps the lifecycle summary and states the active sentence once", async () => {
  const onReactivated = jest.fn();
  updateEventLifecycle.mockResolvedValueOnce({
    event: { ...baseEvent, status: "active", version: 6 },
  });
  render(
    <StatefulEventControls
      initialEvent={{ ...baseEvent, status: "closed", version: 5 }}
      getToken={getToken}
      setDeliveryRequest={jest.fn()}
      onReactivated={onReactivated}
    />,
  );

  const controls = screen.getByRole("region", { name: "Event controls" });
  expect(
    within(controls).getByText("Responses are now closed."),
  ).toBeInTheDocument();
  expect(
    screen.queryByText("This event is active and accepting responses."),
  ).not.toBeInTheDocument();

  await userEvent.click(
    within(controls).getByRole("button", { name: "Reactivate event" }),
  );

  expect(
    await within(controls).findByText(
      "This event is active and accepting responses.",
    ),
  ).toBeInTheDocument();
  // The summary is the only place the sentence appears: no toast repeats it.
  expect(
    screen.getAllByText("This event is active and accepting responses."),
  ).toHaveLength(1);
  expect(within(controls).getAllByRole("status")).toHaveLength(1);
  expect(
    screen.queryByText("Responses are now closed."),
  ).not.toBeInTheDocument();
  expect(
    within(controls).getByRole("button", { name: "Close responses" }),
  ).toBeInTheDocument();
  expect(onReactivated).toHaveBeenCalledTimes(1);
});
