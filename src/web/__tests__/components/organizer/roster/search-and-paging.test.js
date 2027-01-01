/**
 * @jest-environment jsdom
 */

import "@/__tests__/components/organizer/support/workspace-mocks";

import "@testing-library/jest-dom";

import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import {
  fetchRoster,
  fetchRosterSchedule,
  patchRosterParticipant,
} from "@/lib/api/roster";
import { resetServer } from "@/__tests__/components/organizer/support/server";
import {
  rosterListing,
  event,
} from "@/__tests__/components/organizer/support/event";
import { renderView } from "@/__tests__/components/organizer/support/workspace";

describe("scaled organizer workspace", () => {
  beforeEach(resetServer);

  test("keeps filters useful when they return no matches and clears them together", async () => {
    const populatedRoster = rosterListing();
    const emptyFilteredRoster = rosterListing({
      participants: [],
      pagination: { page: 1, pageSize: 50, total: 0, pages: 0 },
      stats: { total: 0, submitted: 0, notSubmitted: 0, groups: [] },
    });
    fetchRoster
      .mockReset()
      .mockResolvedValueOnce(populatedRoster)
      .mockResolvedValueOnce(emptyFilteredRoster)
      .mockResolvedValue(populatedRoster);

    renderView();
    expect(await screen.findByText("Ada Faculty")).toBeInTheDocument();

    await userEvent.type(
      screen.getByLabelText("Search participants"),
      "nobody",
    );
    const noMatch = await screen.findByRole("heading", {
      name: "No matching participants.",
    });
    expect(screen.getByLabelText("Search participants")).toBeEnabled();
    expect(
      screen.getByRole("button", { name: /^Group: Everyone/ }),
    ).toBeEnabled();
    expect(
      screen.getByRole("button", { name: "Remove filter Search: nobody" }),
    ).toBeInTheDocument();
    expect(screen.queryByLabelText("Rows per page")).not.toBeInTheDocument();

    await userEvent.click(
      within(noMatch.closest(".empty-state")).getByRole("button", {
        name: "Clear all",
      }),
    );
    expect(await screen.findByText("Ada Faculty")).toBeInTheDocument();
    expect(screen.getByLabelText("Search participants")).toHaveValue("");
    expect(
      screen.queryByRole("list", { name: "Active filters" }),
    ).not.toBeInTheDocument();
    await waitFor(() =>
      expect(fetchRoster).toHaveBeenLastCalledWith(
        event.code,
        expect.objectContaining({
          page: 1,
          search: "",
          group: "",
          submitted: "",
          invitationStatus: "",
          included: "",
        }),
        "token",
      ),
    );
  });

  test("loads a paginated roster and changes one row from its menu without full schedules", async () => {
    renderView();

    expect(await screen.findByText("Ada Faculty")).toBeInTheDocument();
    expect(fetchRosterSchedule).not.toHaveBeenCalled();
    expect(fetchRoster).toHaveBeenCalledWith(
      event.code,
      expect.objectContaining({ page: 1, pageSize: 50 }),
      "token",
    );
    const rosterSection = document.getElementById("organizer-roster");
    expect(
      within(rosterSection).getByRole("group", { name: "Participant actions" }),
    ).toBeInTheDocument();
    const table = within(rosterSection).getByRole("table", {
      name: "Participants",
    });
    ["Name", "Groups", "Response"].forEach((column) => {
      expect(
        within(table).getByRole("columnheader", { name: column }),
      ).toBeInTheDocument();
    });
    expect(
      within(table).queryByRole("columnheader", { name: "Invitation" }),
    ).toBeNull();
    const row = within(table)
      .getByRole("rowheader", { name: /Ada Faculty/ })
      .closest("tr");
    expect(row).toHaveAttribute("data-roster-participant-id", "roster-1");
    expect(row).toHaveTextContent("Faculty");
    expect(row).toHaveTextContent("Weight 0.8");
    await userEvent.click(
      within(row).getByRole("button", { name: "Actions for Ada Faculty" }),
    );
    await userEvent.click(
      screen.getByRole("menuitem", { name: "Leave out of results" }),
    );
    await waitFor(() =>
      expect(patchRosterParticipant).toHaveBeenCalledWith(
        event.code,
        "roster-1",
        { included: false, expectedVersion: 1 },
        "token",
      ),
    );
    expect(
      await screen.findByText("Ada Faculty is left out of the results."),
    ).toBeInTheDocument();

    await userEvent.type(
      screen.getByLabelText("Search participants"),
      "ada@example.com",
    );
    await waitFor(() =>
      expect(fetchRoster).toHaveBeenCalledWith(
        event.code,
        expect.objectContaining({
          page: 1,
          pageSize: 50,
          search: "ada@example.com",
        }),
        "token",
      ),
    );

    await userEvent.click(
      within(row).getByRole("button", { name: "Edit schedule" }),
    );
    await waitFor(() =>
      expect(fetchRosterSchedule).toHaveBeenCalledWith(
        event.code,
        "roster-1",
        "token",
      ),
    );
  });
});
