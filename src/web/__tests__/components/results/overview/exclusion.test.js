/**
 * @jest-environment jsdom
 */

import "@/__tests__/components/results/support/api-mocks";

import "@testing-library/jest-dom";

import { screen } from "@testing-library/react";
import { resetPanel } from "@/__tests__/components/results/support/panel";
import {
  renderDrawer,
  renderDrawerProps,
} from "@/__tests__/components/results/support/drawer";
import { within, fireEvent } from "@testing-library/react";
import { ManagedScheduleDrawer } from "@/components/organizer/OrganizerPanels";
beforeEach(resetPanel);

test("managed schedule drawer locks editing while saving, closed, or conflicted, but not while left out", () => {
  const onCountIn = jest.fn();
  const { rerender } = renderDrawer({ leftOut: true, onCountIn });
  expect(screen.getByRole("status")).toHaveTextContent(
    "Temporary Taylor is left out of the results, so their answers don't count.",
  );
  // Leaving someone out only changes the results; their schedule still saves.
  expect(
    within(
      screen.getByRole("group", { name: "Availability status" }),
    ).getByRole("button", { name: "Busy" }),
  ).toBeEnabled();
  expect(screen.getByRole("button", { name: "Save draft" })).toBeEnabled();
  expect(
    screen.getByRole("button", { name: "Submit on behalf" }),
  ).toBeEnabled();
  expect(screen.getByRole("button", { name: "Cancel" })).toBeEnabled();
  fireEvent.click(screen.getByRole("button", { name: "Count them again" }));
  expect(onCountIn).toHaveBeenCalledTimes(1);

  rerender(
    <ManagedScheduleDrawer {...renderDrawerProps({ responsesOpen: false })} />,
  );
  expect(screen.getByRole("note")).toHaveTextContent(
    "Availability can only be edited while this event is active.",
  );
  expect(
    within(
      screen.getByRole("group", { name: "Availability status" }),
    ).getByRole("button", { name: "Busy" }),
  ).toBeDisabled();
  expect(screen.getByRole("button", { name: "Save draft" })).toBeDisabled();

  // A lock reason of the caller's, and Close in place of Cancel once saved.
  rerender(
    <ManagedScheduleDrawer
      {...renderDrawerProps({
        responsesOpen: false,
        lockReason: "The deadline has passed.",
        saved: true,
      })}
    />,
  );
  expect(screen.getByRole("note")).toHaveTextContent(
    "The deadline has passed.",
  );
  expect(screen.getByRole("button", { name: "Close" })).toBeEnabled();
  expect(
    screen.queryByRole("button", { name: "Cancel" }),
  ).not.toBeInTheDocument();

  rerender(
    <ManagedScheduleDrawer
      {...renderDrawerProps({
        saving: true,
        status: "Draft saved.",
      })}
    />,
  );
  const savingButtons = screen.getAllByRole("button", { name: "Saving..." });
  expect(savingButtons).toHaveLength(2);
  savingButtons.forEach((button) => expect(button).toBeDisabled());
  expect(screen.getByRole("button", { name: "Cancel" })).toBeDisabled();
  expect(
    within(screen.getByRole("dialog")).getByRole("button", {
      name: "Close schedule editor",
    }),
  ).toBeDisabled();
  expect(screen.getByRole("status")).toHaveTextContent("Draft saved.");

  const onReloadLatest = jest.fn();
  rerender(
    <ManagedScheduleDrawer
      {...renderDrawerProps({
        error: "This response changed after you opened it.",
        conflictParticipant: { id: "roster-1", version: 2 },
        onReloadLatest,
      })}
    />,
  );
  expect(screen.getByRole("alert")).toHaveTextContent(
    "This response changed after you opened it.",
  );
  expect(
    screen.getByRole("button", { name: "Submit on behalf" }),
  ).toBeDisabled();
  fireEvent.click(
    screen.getByRole("button", { name: "Reload latest response" }),
  );
  expect(onReloadLatest).toHaveBeenCalledTimes(1);
});
