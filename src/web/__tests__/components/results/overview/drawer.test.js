/**
 * @jest-environment jsdom
 */

import "@/__tests__/components/results/support/api-mocks";

import "@testing-library/jest-dom";

import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ManagedScheduleDrawer } from "@/components/organizer/OrganizerPanels";
import { resetPanel } from "@/__tests__/components/results/support/panel";
import {
  renderDrawer,
  renderDrawerProps,
} from "@/__tests__/components/results/support/drawer";

beforeEach(resetPanel);

test("managed schedule drawer is a labelled modal dialog that traps focus and closes on Escape", async () => {
  const { props } = renderDrawer();

  const dialog = screen.getByRole("dialog", {
    name: "Edit Temporary Taylor's schedule",
  });
  expect(dialog).toHaveAttribute("aria-modal", "true");
  expect(screen.getByText("Temporary participant")).toBeInTheDocument();
  expect(document.body.style.overflow).toBe("hidden");

  const closeButton = within(dialog).getByRole("button", {
    name: "Close schedule editor",
  });
  expect(closeButton).toHaveFocus();

  expect(dialog).toHaveTextContent(
    "You and this participant edit the same response.",
  );
  expect(dialog).not.toHaveTextContent("never be silently overwritten");
  expect(
    within(dialog).queryByRole("textbox", { name: "Event display name" }),
  ).not.toBeInTheDocument();
  expect(screen.getByText("Mark times as")).toBeInTheDocument();
  const choices = screen.getByRole("group", { name: "Availability status" });
  expect(
    within(choices).getByRole("button", { name: "Available" }),
  ).toHaveAttribute("aria-pressed", "true");
  expect(within(choices).getByRole("button", { name: "Busy" })).toHaveAttribute(
    "aria-pressed",
    "false",
  );
  await userEvent.click(within(choices).getByRole("button", { name: "Busy" }));
  expect(props.onAvailabilityValueChange).toHaveBeenCalledWith(0);

  await userEvent.click(
    within(dialog).getByRole("button", { name: "Submit on behalf" }),
  );
  expect(props.onSubmit).toHaveBeenCalledTimes(1);
  await userEvent.click(
    within(dialog).getByRole("button", { name: "Save draft" }),
  );
  expect(props.onSaveDraft).toHaveBeenCalledTimes(1);

  // Shift+Tab from the first focusable control wraps to the last one.
  closeButton.focus();
  await userEvent.keyboard("{Shift>}{Tab}{/Shift}");
  expect(
    within(dialog).getByRole("button", { name: "Submit on behalf" }),
  ).toHaveFocus();

  await userEvent.keyboard("{Escape}");
  expect(props.onClose).toHaveBeenCalledTimes(1);
});

test("managed schedule drawer explains who can edit each kind of participant", () => {
  const { rerender } = renderDrawer({
    participant: {
      id: "roster-2",
      name: "Full Fiona",
      accountAccess: "full",
      canOrganizerEditAvailability: true,
    },
  });
  expect(
    screen.getByText("Full account · not responded yet"),
  ).toBeInTheDocument();
  expect(screen.getByRole("dialog")).toHaveTextContent(
    "You can enter this schedule until they join, save, or submit it themselves; after that only they can change it.",
  );

  // Organizer-managed people are always shared, whatever their account.
  rerender(
    <ManagedScheduleDrawer
      {...renderDrawerProps({
        participant: {
          id: "roster-3",
          name: "Managed Morgan",
          accountAccess: "full",
          organizerManaged: true,
        },
      })}
    />,
  );
  expect(screen.getByText("Organizer-managed participant")).toBeInTheDocument();
  expect(screen.getByRole("dialog")).toHaveTextContent(
    "You and this participant edit the same response.",
  );
});
