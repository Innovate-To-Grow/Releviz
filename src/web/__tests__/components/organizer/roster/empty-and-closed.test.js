/**
 * @jest-environment jsdom
 */

import "@/__tests__/components/organizer/support/workspace-mocks";

import "@testing-library/jest-dom";

import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { fetchRoster } from "@/lib/api/roster";
import { resetServer } from "@/__tests__/components/organizer/support/server";
import { renderView } from "@/__tests__/components/organizer/support/workspace";
import {
  event,
  rosterListing,
} from "@/__tests__/components/organizer/support/event";

describe("scaled organizer workspace", () => {
  beforeEach(resetServer);

  test("keeps a closed roster searchable but blocks every mutation control", async () => {
    renderView(jest.fn(), { ...event, status: "closed" });
    await screen.findByText("Ada Faculty");

    expect(
      screen.getByText(
        "Responses are closed, so this list is read-only. Reactivate the event to make changes.",
      ),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "+ Add person" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Import" })).toBeDisabled();
    expect(
      screen.queryByRole("button", { name: "Email" }),
    ).not.toBeInTheDocument();
    expect(screen.getByLabelText("Search participants")).toBeEnabled();
    expect(
      screen.getByRole("button", { name: /^Group: Everyone/ }),
    ).toBeEnabled();
    expect(
      screen.getByLabelText("Select everyone on this page"),
    ).toBeDisabled();
    expect(screen.getByLabelText("Select Ada Faculty")).toBeDisabled();
    // Schedules can still be looked at; the drawer itself is read-only.
    expect(screen.getByRole("button", { name: "Edit schedule" })).toBeEnabled();
    await userEvent.click(
      screen.getByRole("button", { name: "Actions for Ada Faculty" }),
    );
    expect(
      screen.getByRole("menuitem", { name: "Leave out of results" }),
    ).toBeDisabled();
    expect(
      screen.getByRole("menuitem", { name: "Remove from event…" }),
    ).toBeDisabled();
  });

  test("turns a genuinely empty roster into a focused invitation state", async () => {
    fetchRoster.mockResolvedValueOnce(
      rosterListing({
        participants: [],
        pagination: { page: 1, pageSize: 50, total: 0, pages: 0 },
        stats: { total: 0, submitted: 0, notSubmitted: 0, groups: [] },
        overall: { total: 0, submitted: 0, notSubmitted: 0 },
      }),
    );

    renderView();

    expect(
      await screen.findByRole("heading", { name: "No participants yet" }),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        "Add people one at a time or import a list. Nobody is emailed until you invite them.",
      ),
    ).toBeInTheDocument();
    // The header keeps its actions; the empty state repeats them.
    expect(
      screen.getAllByRole("button", { name: "+ Add person" }),
    ).toHaveLength(2);
    expect(
      screen.getByRole("button", { name: "Import a spreadsheet" }),
    ).toBeInTheDocument();
    expect(
      screen.queryByLabelText("Search participants"),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("region", { name: "Selected people" }),
    ).not.toBeInTheDocument();
    expect(screen.queryByLabelText("Rows per page")).not.toBeInTheDocument();
  });

  test("does not render pagination for a one-participant roster", async () => {
    renderView();

    const rosterSection = document.getElementById("organizer-roster");
    expect(
      await within(rosterSection).findByText("Ada Faculty"),
    ).toBeInTheDocument();
    expect(
      within(rosterSection).queryByLabelText("Rows per page"),
    ).not.toBeInTheDocument();
    expect(
      within(rosterSection).queryByRole("button", { name: "Previous" }),
    ).not.toBeInTheDocument();
    expect(
      within(rosterSection).queryByRole("button", { name: "Next" }),
    ).not.toBeInTheDocument();
  });
});
