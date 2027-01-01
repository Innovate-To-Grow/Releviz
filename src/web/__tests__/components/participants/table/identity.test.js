/**
 * @jest-environment jsdom
 */

import "@testing-library/jest-dom";

import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import {
  person,
  renderRow,
  row,
  openMenu,
} from "@/__tests__/components/participants/table/row-fixtures";

describe("ParticipantRow", () => {
  test("shows the contact line, groups, badges and every action", async () => {
    const user = userEvent.setup();
    const p = person({ phone: "+1 555 0100", submitted: true });
    const handlers = renderRow(p);

    expect(row()).toHaveAttribute("data-roster-participant-id", "11");
    await user.click(
      screen.getByRole("checkbox", { name: "Select Ada Lovelace" }),
    );
    expect(handlers.onToggleSelect).toHaveBeenCalledWith("11", true);

    const nameButton = screen.getByRole("button", { name: /^Ada Lovelace/ });
    expect(nameButton).toHaveTextContent("ada@example.com · +1 555 0100");
    await user.click(nameButton);
    expect(handlers.onOpen).toHaveBeenCalledWith(p);

    const cells = within(row()).getAllByRole("cell");
    expect(cells[1]).toHaveTextContent("Design");
    expect(screen.getByText("Submitted")).toHaveClass("status-badge");
    expect(row().querySelectorAll(".status-badge")).toHaveLength(1);
    expect(cells[2]).toHaveClass("participants-table__response");
    expect(cells[2]).toContainElement(screen.getByText("Submitted"));
    expect(row().querySelector(".participants-table__invitation")).toBeNull();
    expect(cells).toHaveLength(4);

    await user.click(screen.getByRole("button", { name: "Edit schedule" }));
    expect(handlers.onEditSchedule).toHaveBeenCalledWith(p);

    await openMenu(user);
    const menu = screen.getByRole("menu");
    expect(
      within(menu)
        .getAllByRole("menuitem")
        .map((item) => item.textContent),
    ).toEqual([
      "Details",
      "Send invitation",
      "Leave out of results",
      "Remove from event…",
    ]);
    await user.click(screen.getByRole("menuitem", { name: "Details" }));
    expect(handlers.onOpen).toHaveBeenCalledTimes(2);
    await openMenu(user);
    await user.click(screen.getByRole("menuitem", { name: "Send invitation" }));
    expect(handlers.onSendInvitation).toHaveBeenCalledWith(p);
    await openMenu(user);
    await user.click(
      screen.getByRole("menuitem", { name: "Leave out of results" }),
    );
    expect(handlers.onToggleIncluded).toHaveBeenCalledWith(p);
    await openMenu(user);
    await user.click(
      screen.getByRole("menuitem", { name: "Remove from event…" }),
    );
    expect(handlers.onRemove).toHaveBeenCalledWith(p);
  });

  test("never shows the filing address of someone with no email of their own", async () => {
    const user = userEvent.setup();
    renderRow(
      person({
        organizerManaged: true,
        email: "organizer@example.com",
        groups: [],
      }),
    );
    expect(row()).not.toHaveTextContent("organizer@example.com");
    expect(
      screen.getByRole("button", { name: /^Ada Lovelace/ }),
    ).toHaveTextContent("No email · you enter their schedule");
    const badge = screen.getByText("Not submitted");
    expect(badge).toHaveClass("status-badge", "bg-secondary-subtle");
    expect(badge.querySelector(".status-badge__dot")).not.toBeNull();
    expect(row().querySelectorAll(".status-badge")).toHaveLength(1);
    expect(screen.getByText("No group")).toHaveClass("visually-hidden");
    await openMenu(user);
    expect(screen.queryByRole("menuitem", { name: /invitation/ })).toBeNull();
  });

  test("marks the organizer's own row", async () => {
    const user = userEvent.setup();
    const handlers = renderRow(
      person({ isOrganizer: true, allGroups: true, groups: [] }),
    );
    expect(
      screen.getByRole("button", { name: /^Ada Lovelace \(you\)/ }),
    ).toHaveTextContent("From your account");
    expect(within(row()).getAllByRole("cell")[1]).toHaveTextContent(
      "Every group",
    );
    expect(screen.getByText("Not submitted")).toHaveClass("status-badge");
    expect(row().querySelectorAll(".status-badge")).toHaveLength(1);
    await user.click(screen.getByRole("button", { name: "Edit my schedule" }));
    expect(handlers.onEditSchedule).toHaveBeenCalled();
    await openMenu(user);
    expect(screen.queryByRole("menuitem", { name: /invitation/ })).toBeNull();
    expect(
      screen.getByRole("menuitem", { name: "Remove from event…" }),
    ).toBeEnabled();
  });
});
