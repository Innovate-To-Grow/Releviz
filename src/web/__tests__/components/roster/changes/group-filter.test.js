/**
 * @jest-environment jsdom
 */

import "@/__tests__/components/roster/support/roster-mocks";

import "@testing-library/jest-dom";

import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import {
  deleteRosterGroup,
  fetchRoster,
  renameRosterGroup,
} from "@/lib/api/roster";
import {
  resetPanel,
  renderPanel,
  menuItem,
} from "@/__tests__/components/roster/support/panel";
import { openGroups } from "@/__tests__/components/roster/support/manage-groups";

beforeEach(resetPanel);

describe("RosterPanel manage groups", () => {
  test("follows a renamed or deleted group in the filter and selects a group's people", async () => {
    renameRosterGroup.mockResolvedValue({});
    deleteRosterGroup.mockResolvedValue({});
    await renderPanel();
    fireEvent.click(
      await screen.findByRole("button", { name: /^Group: Everyone/ }),
    );
    fireEvent.click(screen.getByLabelText("Faculty"));
    await waitFor(() =>
      expect(fetchRoster).toHaveBeenLastCalledWith(
        "ROSTER1",
        expect.objectContaining({ group: "Faculty" }),
        "token",
      ),
    );
    let dialog = await openGroups();
    fireEvent.click(
      within(dialog).getByRole("button", { name: "Actions for Faculty" }),
    );
    fireEvent.click(menuItem("Rename"));
    fireEvent.change(within(dialog).getByLabelText("New name for Faculty"), {
      target: { value: "Staff" },
    });
    fireEvent.keyDown(within(dialog).getByLabelText("New name for Faculty"), {
      key: "Enter",
    });
    await waitFor(() =>
      expect(fetchRoster).toHaveBeenLastCalledWith(
        "ROSTER1",
        expect.objectContaining({ group: "Staff" }),
        "token",
      ),
    );
    // The reloaded stats still call it Faculty (the mocks do not follow the
    // rename), so the row keeps its name for the delete below.
    fireEvent.click(
      within(dialog).getByRole("button", { name: "Actions for Faculty" }),
    );
    fireEvent.click(menuItem("Delete group…"));
    fireEvent.submit(
      await screen.findByRole("dialog", { name: "Delete group Faculty?" }),
    );
    await waitFor(() => expect(deleteRosterGroup).toHaveBeenCalled());
    // The filter pointed at another name, so the roster simply reloads.
    expect(
      screen.getByRole("button", { name: /^Group: Staff/ }),
    ).toBeInTheDocument();

    fireEvent.click(
      within(dialog).getByRole("button", { name: "Actions for Faculty" }),
    );
    fireEvent.click(menuItem("Select these 1 people"));
    await waitFor(() =>
      expect(screen.queryByRole("dialog", { name: "Groups" })).toBeNull(),
    );
    await waitFor(() =>
      expect(fetchRoster).toHaveBeenLastCalledWith(
        "ROSTER1",
        expect.objectContaining({ group: "Faculty", page: 1 }),
        "token",
      ),
    );
    expect(
      screen.getByRole("region", { name: "Selected people" }),
    ).toHaveTextContent("everyone matching the filter");

    // Deleting the group the list is filtered by clears the filter.
    dialog = await openGroups();
    fireEvent.click(
      within(dialog).getByRole("button", { name: "Actions for Faculty" }),
    );
    fireEvent.click(menuItem("Delete group…"));
    fireEvent.submit(
      await screen.findByRole("dialog", { name: "Delete group Faculty?" }),
    );
    await waitFor(() =>
      expect(fetchRoster).toHaveBeenLastCalledWith(
        "ROSTER1",
        expect.objectContaining({ group: "" }),
        "token",
      ),
    );
  });

  test("shows group action failures inside the panel", async () => {
    renameRosterGroup.mockRejectedValue(new Error("Rename failed"));
    await renderPanel();
    const dialog = await openGroups();
    fireEvent.click(
      within(dialog).getByRole("button", { name: "Actions for Faculty" }),
    );
    fireEvent.click(menuItem("Rename"));
    fireEvent.change(within(dialog).getByLabelText("New name for Faculty"), {
      target: { value: "Staff" },
    });
    fireEvent.click(within(dialog).getByRole("button", { name: "Save" }));
    expect(await within(dialog).findByRole("alert")).toHaveTextContent(
      "Rename failed",
    );
    expect(within(dialog).getByLabelText("New name for Faculty")).toHaveValue(
      "Staff",
    );
  });
});
