/**
 * @jest-environment jsdom
 */

import "@/__tests__/components/roster/support/roster-mocks";

import "@testing-library/jest-dom";

import { screen } from "@testing-library/react";
import {
  resetPanel,
  renderPanel,
  closePopover,
  menuItem,
} from "@/__tests__/components/roster/support/panel";
import { fetchRoster, patchRosterBulk } from "@/lib/api/roster";
import {
  rosterResponse,
  participant,
  second,
} from "@/__tests__/components/roster/support/people";
import { fireEvent, within, waitFor } from "@testing-library/react";
beforeEach(resetPanel);

describe("RosterPanel search, filters and paging", () => {
  test("selecting everyone matching a Response filter sends its raw API parameters", async () => {
    fetchRoster.mockResolvedValue({
      ...rosterResponse([participant(), second]),
      pagination: { page: 1, pageSize: 2, total: 30, pages: 15 },
    });
    await renderPanel();
    await screen.findByText(/^Temp Person/);
    fireEvent.click(screen.getByRole("button", { name: "Filter" }));
    fireEvent.click(
      within(screen.getByRole("group", { name: "Response" })).getByLabelText(
        "Not invited yet",
      ),
    );
    await waitFor(() =>
      expect(fetchRoster).toHaveBeenLastCalledWith(
        "ROSTER1",
        expect.objectContaining({ invitationStatus: "not_sent" }),
        "token",
      ),
    );
    closePopover();
    fireEvent.click(screen.getByLabelText("Select everyone on this page"));
    fireEvent.click(
      await screen.findByRole("button", { name: "Select all 30 matching" }),
    );
    fireEvent.click(screen.getByRole("button", { name: "More" }));
    fireEvent.click(menuItem("Count in results"));
    fireEvent.submit(
      await screen.findByRole("dialog", { name: "Apply to 30 people?" }),
    );
    await waitFor(() =>
      expect(patchRosterBulk).toHaveBeenCalledWith(
        "ROSTER1",
        expect.objectContaining({
          filter: { submitted: "false", invitationStatus: "not_sent" },
        }),
        "token",
      ),
    );
  });
});
