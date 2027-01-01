/**
 * @jest-environment jsdom
 */

import "@testing-library/jest-dom";

import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import {
  renderPanel,
  menuFor,
  design,
  rowFor,
  sales,
} from "@/__tests__/components/participants/manage-groups/groups-panel";

describe("ManageGroupsPanel", () => {
  test("renames inline with validation, Enter, Escape and Save", async () => {
    const user = userEvent.setup();
    const handlers = renderPanel();
    await menuFor(user, "Design");
    await user.click(screen.getByRole("menuitem", { name: "Rename" }));
    const input = screen.getByRole("textbox", { name: "New name for Design" });
    expect(input).toHaveValue("Design");

    await user.clear(input);
    await user.click(screen.getByRole("button", { name: "Save" }));
    expect(screen.getByRole("alert")).toHaveTextContent("Enter a group name.");
    await user.type(input, "Design");
    expect(screen.queryByRole("alert")).toBeNull();
    fireEvent.keyDown(input, { key: "Enter" });
    // Same name: the form just closes.
    await waitFor(() => expect(screen.queryByRole("textbox")).toBeNull());
    expect(handlers.onRename).not.toHaveBeenCalled();

    await menuFor(user, "Design");
    await user.click(screen.getByRole("menuitem", { name: "Rename" }));
    fireEvent.keyDown(screen.getByRole("textbox"), { key: "Escape" });
    expect(screen.queryByRole("textbox")).toBeNull();
    expect(handlers.onClose).not.toHaveBeenCalled();

    await menuFor(user, "Design");
    await user.click(screen.getByRole("menuitem", { name: "Rename" }));
    await user.clear(screen.getByRole("textbox"));
    await user.type(screen.getByRole("textbox"), "Product");
    await user.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() =>
      expect(handlers.onRename).toHaveBeenCalledWith(design, "Product"),
    );
    await waitFor(() => expect(screen.queryByRole("textbox")).toBeNull());
  });

  test("a rename the parent refuses keeps the form open; Cancel closes it", async () => {
    const user = userEvent.setup();
    renderPanel({ onRename: jest.fn().mockResolvedValue(false) });
    await menuFor(user, "Design");
    await user.click(screen.getByRole("menuitem", { name: "Rename" }));
    await user.type(screen.getByRole("textbox"), "X");
    fireEvent.keyDown(screen.getByRole("textbox"), { key: "Enter" });
    await waitFor(() =>
      expect(screen.getByRole("textbox")).toBeInTheDocument(),
    );
    await user.click(
      within(rowFor("DesignX")).getByRole("button", { name: "Cancel" }),
    );
    expect(screen.queryByRole("textbox")).toBeNull();
  });

  test("Count only asks first and names how many are left out", async () => {
    const user = userEvent.setup();
    const handlers = renderPanel();
    await menuFor(user, "Sales");
    await user.click(
      screen.getByRole("menuitem", { name: "Count only this group…" }),
    );
    const dialog = screen.getByRole("dialog", {
      name: "Count only Sales in the results?",
    });
    expect(dialog).toHaveTextContent(
      "6 people outside Sales will be left out. Weights don't change.",
    );
    // Escape reaches the dialog, not the drawer behind it.
    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByRole("dialog", { name: /Count only/ })).toBeNull();
    expect(handlers.onClose).not.toHaveBeenCalled();

    await menuFor(user, "Sales");
    await user.click(
      screen.getByRole("menuitem", { name: "Count only this group…" }),
    );
    await user.click(
      screen.getByRole("button", { name: "Count only this group" }),
    );
    await waitFor(() =>
      expect(handlers.onCountOnly).toHaveBeenCalledWith(sales),
    );
    await waitFor(() =>
      expect(screen.queryByRole("dialog", { name: /Count only/ })).toBeNull(),
    );
  });

  test("Delete asks first, then deletes", async () => {
    const user = userEvent.setup();
    const handlers = renderPanel();
    await menuFor(user, "Design");
    await user.click(screen.getByRole("menuitem", { name: "Delete group…" }));
    expect(
      screen.getByRole("dialog", { name: "Delete group Design?" }),
    ).toHaveTextContent("People stay on the participant list.");
    await user.click(screen.getByRole("button", { name: "Delete group" }));
    await waitFor(() => expect(handlers.onDelete).toHaveBeenCalledWith(design));
  });

  test("Select these people hands the group back and empty groups cannot be selected", async () => {
    const user = userEvent.setup();
    const handlers = renderPanel();
    await menuFor(user, "Design");
    await user.click(
      screen.getByRole("menuitem", { name: "Select these 4 people" }),
    );
    expect(handlers.onSelectPeople).toHaveBeenCalledWith(design);
    await menuFor(user, "Empty");
    expect(
      screen.getByRole("menuitem", { name: "Select these 0 people" }),
    ).toBeDisabled();
    expect(
      screen.getByRole("menuitem", { name: "Count only this group…" }),
    ).toBeDisabled();
  });
});
