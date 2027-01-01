/**
 * @jest-environment jsdom
 */

import "@/__tests__/components/results/support/api-mocks";

import "@testing-library/jest-dom";

import { screen } from "@testing-library/react";
import {
  resetPanel,
  baseEvent,
} from "@/__tests__/components/results/support/panel";
import { render, act, waitFor } from "@testing-library/react";
import { OverviewPanel } from "@/components/schedule/OrganizerScalePanels";
import { createRef } from "react";
import userEvent from "@testing-library/user-event";
beforeEach(resetPanel);

test.each([
  [
    "a finalized event",
    { status: "finalized" },
    "Reactivate this finalized event before editing it.",
  ],
  [
    "an archived event",
    { status: "archived" },
    "Reactivate this archived event before editing it.",
  ],
  [
    "an event with a confirmed meeting",
    { finalMeeting: { id: "final-1" } },
    "Reactivate the event before editing a confirmed meeting.",
  ],
])(
  "overview says why %s cannot be edited, in the page itself",
  (_label, overrides, reason) => {
    render(<OverviewPanel event={{ ...baseEvent, ...overrides }} />);

    expect(
      screen.getByText(
        `Review the event schedule and response settings. ${reason}`,
      ),
    ).toBeInTheDocument();
  },
);

test("the overview opens its inline editor when the workspace asks it to", async () => {
  const ref = createRef();
  render(
    <OverviewPanel ref={ref} event={baseEvent} onEventSaved={jest.fn()} />,
  );
  expect(
    screen.queryByRole("region", { name: "Edit event" }),
  ).not.toBeInTheDocument();

  act(() => ref.current.edit());

  expect(
    await screen.findByRole("region", { name: "Edit event" }),
  ).toBeInTheDocument();
  await waitFor(() =>
    expect(screen.getByRole("heading", { name: "Edit event" })).toHaveFocus(),
  );
});

test("the overview opens the editor on the deadline when that is what was asked for", async () => {
  const ref = createRef();
  render(
    <OverviewPanel ref={ref} event={baseEvent} onEventSaved={jest.fn()} />,
  );

  act(() => ref.current.edit({ field: "deadline" }));
  const editor = await screen.findByTestId("event-editor");
  expect(editor).toHaveAttribute("data-focus-field", "deadline");
  // The field takes the focus, not the editor's heading.
  await act(async () => {
    await new Promise((resolve) => window.setTimeout(resolve, 5));
  });
  expect(screen.getByRole("heading", { name: "Edit event" })).not.toHaveFocus();

  // Closing and opening it again through the button starts from the top.
  await userEvent.click(screen.getByRole("button", { name: "Cancel" }));
  await userEvent.click(screen.getByRole("button", { name: "Edit event" }));
  expect(await screen.findByTestId("event-editor")).not.toHaveAttribute(
    "data-focus-field",
  );
  await waitFor(() =>
    expect(screen.getByRole("heading", { name: "Edit event" })).toHaveFocus(),
  );
});

test("the overview does not open an editor for an event that cannot be edited", () => {
  const ref = createRef();
  render(
    <OverviewPanel
      ref={ref}
      event={{ ...baseEvent, status: "finalized" }}
      onEventSaved={jest.fn()}
    />,
  );

  act(() => ref.current.edit());

  expect(
    screen.queryByRole("region", { name: "Edit event" }),
  ).not.toBeInTheDocument();
});
