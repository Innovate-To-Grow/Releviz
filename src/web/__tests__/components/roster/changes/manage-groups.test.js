/**
 * @jest-environment jsdom
 */

import "@/__tests__/components/roster/support/roster-mocks";

import "@testing-library/jest-dom";

import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import {
  createRosterGroup,
  deleteRosterGroup,
  fetchRoster,
  includeOnlyRosterGroup,
  patchRosterBulk,
  renameRosterGroup,
} from "@/lib/api/roster";
import {
  resetPanel,
  renderPanel,
  findToast,
  menuItem,
} from "@/__tests__/components/roster/support/panel";
import {
  groupStats,
  rosterResponse,
  participant,
  second,
} from "@/__tests__/components/roster/support/people";
import { openGroups } from "@/__tests__/components/roster/support/manage-groups";

beforeEach(resetPanel);

describe("RosterPanel manage groups", () => {
  test("renames, deletes, weights, counts and creates groups from the panel", async () => {
    renameRosterGroup.mockResolvedValue({
      groups: [{ id: 11, name: "Staff", count: 1, weight: 1, included: true }],
    });
    deleteRosterGroup.mockResolvedValue({ groups: [] });
    createRosterGroup.mockResolvedValue({
      group: { id: 14, name: "Guests" },
      groups: [...groupStats, { id: 14, name: "Guests", count: 0 }],
    });
    includeOnlyRosterGroup.mockResolvedValue({
      groups: groupStats,
      resultsRevision: 12,
    });
    const onResultsInvalidated = jest.fn();
    fetchRoster.mockResolvedValue(
      rosterResponse([participant(), second], {
        stats: {
          total: 2,
          submitted: 1,
          notSubmitted: 1,
          groups: [
            { ...groupStats[0], included: false },
            groupStats[1],
            { id: null, name: "", count: 1, weight: 1, included: true },
          ],
        },
      }),
    );
    await renderPanel({ onResultsInvalidated });
    const dialog = await openGroups();

    // Weight and counting for a group, and for the people in no group.
    fireEvent.change(within(dialog).getByLabelText("Weight for Faculty"), {
      target: { value: "0.5" },
    });
    fireEvent.blur(within(dialog).getByLabelText("Weight for Faculty"));
    await waitFor(() =>
      expect(patchRosterBulk).toHaveBeenCalledWith(
        "ROSTER1",
        {
          group: "Faculty",
          updates: { weight: 0.5 },
          idempotencyKey: "roster-key",
        },
        "token",
      ),
    );
    expect(await findToast("Set weight 0.5 for 2 people.")).toBeInTheDocument();
    expect(onResultsInvalidated).toHaveBeenCalledWith(8);
    fireEvent.click(
      within(dialog).getByLabelText("Count No group in the results"),
    );
    await waitFor(() =>
      expect(patchRosterBulk).toHaveBeenLastCalledWith(
        "ROSTER1",
        {
          group: "",
          updates: { included: false },
          idempotencyKey: "roster-key",
        },
        "token",
      ),
    );
    expect(
      await findToast("Left 2 people out of the results."),
    ).toBeInTheDocument();
    fireEvent.click(
      within(dialog).getByLabelText("Count Faculty in the results"),
    );
    expect(
      await findToast("2 people now count in the results."),
    ).toBeInTheDocument();

    // Count only this group.
    fireEvent.click(
      within(dialog).getByRole("button", { name: "Actions for Faculty" }),
    );
    fireEvent.click(menuItem("Count only this group…"));
    fireEvent.click(
      within(
        await screen.findByRole("dialog", {
          name: "Count only Faculty in the results?",
        }),
      ).getByRole("button", { name: "Count only this group" }),
    );
    await waitFor(() =>
      expect(includeOnlyRosterGroup).toHaveBeenCalledWith(
        "ROSTER1",
        11,
        "token",
      ),
    );
    expect(
      await findToast("Only Faculty counts in the results now."),
    ).toBeInTheDocument();
    expect(onResultsInvalidated).toHaveBeenCalledWith(12);

    // Create, rename and delete.
    fireEvent.click(
      within(dialog).getByRole("button", { name: "+ New group" }),
    );
    fireEvent.change(within(dialog).getByLabelText("New group name"), {
      target: { value: "Guests" },
    });
    fireEvent.click(within(dialog).getByRole("button", { name: "Create" }));
    expect(await findToast("Created group Guests.")).toBeInTheDocument();
    expect(await within(dialog).findByText("Guests")).toBeInTheDocument();

    fetchRoster.mockResolvedValue(
      rosterResponse([participant(), second], {
        stats: {
          total: 2,
          submitted: 1,
          notSubmitted: 1,
          groups: [
            { id: 11, name: "Staff", count: 1, weight: 1, included: true },
            groupStats[1],
          ],
        },
      }),
    );
    fireEvent.click(
      within(dialog).getByRole("button", { name: "Actions for Faculty" }),
    );
    fireEvent.click(menuItem("Rename"));
    fireEvent.change(within(dialog).getByLabelText("New name for Faculty"), {
      target: { value: "Staff" },
    });
    fireEvent.click(within(dialog).getByRole("button", { name: "Save" }));
    await waitFor(() =>
      expect(renameRosterGroup).toHaveBeenCalledWith(
        "ROSTER1",
        11,
        { name: "Staff" },
        "token",
      ),
    );
    expect(await findToast("Renamed Faculty to Staff.")).toBeInTheDocument();
    expect(await within(dialog).findByText("Staff")).toBeInTheDocument();

    fireEvent.click(
      within(dialog).getByRole("button", { name: "Actions for Staff" }),
    );
    fireEvent.click(menuItem("Delete group…"));
    fireEvent.click(
      within(
        await screen.findByRole("dialog", { name: "Delete group Staff?" }),
      ).getByRole("button", { name: "Delete group" }),
    );
    await waitFor(() =>
      expect(deleteRosterGroup).toHaveBeenCalledWith("ROSTER1", 11, "token"),
    );
    expect(await findToast("Deleted Staff.")).toBeInTheDocument();
  });
});
