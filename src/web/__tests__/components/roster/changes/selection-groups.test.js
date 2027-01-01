/**
 * @jest-environment jsdom
 */

import "@/__tests__/components/roster/support/roster-mocks";

import "@testing-library/jest-dom";

import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import {
  createRosterGroup,
  fetchRoster,
  patchRosterBulk,
} from "@/lib/api/roster";
import {
  resetPanel,
  renderPanel,
  menuItem,
  findToast,
  toast,
} from "@/__tests__/components/roster/support/panel";
import {
  rosterResponse,
  participant,
  groupStats,
} from "@/__tests__/components/roster/support/people";

beforeEach(resetPanel);

describe("RosterPanel selection and bulk changes", () => {
  test("sends the active filter as the selector for everyone matching", async () => {
    fetchRoster.mockResolvedValue({
      ...rosterResponse([participant()]),
      pagination: { page: 1, pageSize: 1, total: 3, pages: 3 },
    });
    await renderPanel();
    fireEvent.change(await screen.findByLabelText("Search participants"), {
      target: { value: "temp" },
    });
    await waitFor(() =>
      expect(fetchRoster).toHaveBeenLastCalledWith(
        "ROSTER1",
        expect.objectContaining({ search: "temp" }),
        "token",
      ),
    );
    fireEvent.click(screen.getByLabelText("Select everyone on this page"));
    fireEvent.click(
      screen.getByRole("button", { name: "Select all 3 matching" }),
    );
    fireEvent.click(screen.getByRole("button", { name: "More" }));
    fireEvent.click(menuItem("Count in results"));
    fireEvent.submit(
      await screen.findByRole("dialog", { name: "Apply to 3 people?" }),
    );
    await waitFor(() =>
      expect(patchRosterBulk).toHaveBeenCalledWith(
        "ROSTER1",
        expect.objectContaining({ filter: { search: "temp" } }),
        "token",
      ),
    );
  });

  test("changes groups for the selected people through the picker", async () => {
    await renderPanel();
    fireEvent.click(await screen.findByLabelText("Select Temp Person"));
    fireEvent.click(screen.getByLabelText("Select Second Person"));
    fireEvent.click(screen.getByRole("button", { name: "Groups…" }));
    const picker = await screen.findByRole("dialog", {
      name: "Groups for 2 selected people",
    });
    expect(within(picker).getByLabelText("Faculty").indeterminate).toBe(true);
    expect(picker).toHaveTextContent("1 of 2");
    fireEvent.click(within(picker).getByLabelText("Students"));
    fireEvent.click(within(picker).getByLabelText("Faculty"));
    fireEvent.click(within(picker).getByRole("button", { name: "Apply" }));
    await waitFor(() =>
      expect(patchRosterBulk).toHaveBeenCalledWith(
        "ROSTER1",
        {
          participantIds: ["p-1", "p-2"],
          updates: { addGroups: ["Faculty", "Students"] },
          idempotencyKey: "roster-key",
        },
        "token",
      ),
    );
    expect(await findToast("Updated groups for 2 people.")).toBeInTheDocument();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  test("starts the picker mixed for everyone matching and creates a group inside it", async () => {
    createRosterGroup.mockResolvedValue({
      group: { id: 13, name: "Staff" },
      groups: [...groupStats, { id: 13, name: "Staff", count: 0 }],
    });
    fetchRoster.mockResolvedValue({
      ...rosterResponse([participant()]),
      pagination: { page: 1, pageSize: 1, total: 30, pages: 30 },
    });
    await renderPanel();
    fireEvent.click(
      await screen.findByLabelText("Select everyone on this page"),
    );
    fireEvent.click(
      screen.getByRole("button", { name: "Select all 30 matching" }),
    );
    fireEvent.click(screen.getByRole("button", { name: "Groups…" }));
    const picker = await screen.findByRole("dialog", {
      name: "Groups for 30 selected people",
    });
    expect(within(picker).getByLabelText("Faculty").indeterminate).toBe(true);
    expect(picker).not.toHaveTextContent("of 30");
    fireEvent.click(
      within(picker).getByRole("button", { name: "+ New group" }),
    );
    fireEvent.change(within(picker).getByLabelText("New group name"), {
      target: { value: "Staff" },
    });
    fireEvent.click(within(picker).getByRole("button", { name: "Create" }));
    expect(await within(picker).findByLabelText("Staff")).toBeChecked();
    expect(toast("Created group Staff.")).toBeInTheDocument();
    fireEvent.click(
      within(picker).getByLabelText(
        "Every group, including groups added later",
      ),
    );
    fireEvent.click(within(picker).getByRole("button", { name: "Apply" }));
    fireEvent.submit(
      await screen.findByRole("dialog", { name: "Apply to 30 people?" }),
    );
    await waitFor(() =>
      expect(patchRosterBulk).toHaveBeenCalledWith(
        "ROSTER1",
        {
          filter: { all: true },
          updates: { addGroups: ["Staff"], allGroups: true },
          idempotencyKey: "roster-key",
        },
        "token",
      ),
    );

    // Closing the picker without applying changes nothing.
    fireEvent.click(screen.getByRole("button", { name: "Groups…" }));
    fireEvent.click(
      within(
        await screen.findByRole("dialog", {
          name: "Groups for 30 selected people",
        }),
      ).getByRole("button", { name: "Cancel" }),
    );
    expect(patchRosterBulk).toHaveBeenCalledTimes(1);
  });
});
