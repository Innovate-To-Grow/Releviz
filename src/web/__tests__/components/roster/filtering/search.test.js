/**
 * @jest-environment jsdom
 */

import "@/__tests__/components/roster/support/roster-mocks";

import "@testing-library/jest-dom";

import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { fetchRoster } from "@/lib/api/roster";
import {
  resetPanel,
  renderPanel,
  closePopover,
} from "@/__tests__/components/roster/support/panel";
import {
  rosterResponse,
  participant,
} from "@/__tests__/components/roster/support/people";

beforeEach(resetPanel);

describe("RosterPanel search, filters and paging", () => {
  test("searches with a debounce, shows chips, and clears them together", async () => {
    await renderPanel();
    const search = await screen.findByLabelText("Search participants");
    expect(search).toHaveAttribute(
      "placeholder",
      "Search name, email, phone or group",
    );
    fireEvent.change(search, { target: { value: " zed " } });
    await waitFor(() =>
      expect(fetchRoster).toHaveBeenLastCalledWith(
        "ROSTER1",
        expect.objectContaining({ search: "zed", page: 1 }),
        "token",
      ),
    );
    expect(
      screen.getByRole("button", { name: "Remove filter Search: zed" }),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Filter" }));
    fireEvent.click(
      within(screen.getByRole("group", { name: "Response" })).getByLabelText(
        "Not submitted",
      ),
    );
    await waitFor(() =>
      expect(fetchRoster).toHaveBeenLastCalledWith(
        "ROSTER1",
        expect.objectContaining({
          search: "zed",
          submitted: "false",
          invitationStatus: "",
        }),
        "token",
      ),
    );
    closePopover();
    fireEvent.click(
      screen.getByRole("button", { name: "Remove filter Search: zed" }),
    );
    expect(search).toHaveValue("");
    await waitFor(() =>
      expect(fetchRoster).toHaveBeenLastCalledWith(
        "ROSTER1",
        expect.objectContaining({ search: "", submitted: "false" }),
        "token",
      ),
    );
    fireEvent.click(
      screen.getByRole("button", {
        name: "Remove filter Response: Not submitted",
      }),
    );
    await waitFor(() =>
      expect(screen.queryByRole("list", { name: "Active filters" })).toBeNull(),
    );

    closePopover();
    // No match: the empty state offers to clear everything.
    fetchRoster.mockResolvedValueOnce({
      ...rosterResponse([]),
      overall: rosterResponse([participant()]).overall,
    });
    fireEvent.click(screen.getByRole("button", { name: "Filter" }));
    fireEvent.click(
      within(screen.getByRole("group", { name: "Response" })).getByLabelText(
        "Invite failed",
      ),
    );
    expect(
      await screen.findByRole("heading", { name: "No matching participants." }),
    ).toBeInTheDocument();
    fireEvent.click(
      within(
        screen
          .getByRole("heading", { name: "No matching participants." })
          .closest(".empty-state"),
      ).getByRole("button", { name: "Clear all" }),
    );
    expect(await screen.findByText(/^Temp Person/)).toBeInTheDocument();
    expect(
      screen.queryByRole("list", { name: "Active filters" }),
    ).not.toBeInTheDocument();
  });
});
