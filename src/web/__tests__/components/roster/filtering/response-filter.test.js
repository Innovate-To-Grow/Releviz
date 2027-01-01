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
} from "@/__tests__/components/roster/support/panel";
import { fireEvent, within, waitFor } from "@testing-library/react";
import { fetchRoster } from "@/lib/api/roster";
beforeEach(resetPanel);

describe("RosterPanel search, filters and paging", () => {
  test("the Response filter is one choice that sets both API parameters and one chip", async () => {
    await renderPanel();
    await screen.findByText(/^Temp Person/);
    fireEvent.click(screen.getByRole("button", { name: "Filter" }));
    expect(screen.queryByRole("group", { name: "Invitation" })).toBeNull();
    const response = () => screen.getByRole("group", { name: "Response" });
    const lastQuery = () => fetchRoster.mock.calls.at(-1)[1];

    fireEvent.click(within(response()).getByLabelText("Invited"));
    await waitFor(() =>
      expect(lastQuery()).toEqual(
        expect.objectContaining({
          submitted: "false",
          invitationStatus: "sent",
          page: 1,
        }),
      ),
    );
    expect(screen.getByRole("button", { name: /^Filter/ })).toHaveTextContent(
      "Filter1 active",
    );
    const chips = within(
      screen.getByRole("list", { name: "Active filters" }),
    ).getAllByRole("button", { name: /^Remove filter/ });
    expect(chips.map((chip) => chip.getAttribute("aria-label"))).toEqual([
      "Remove filter Response: Invited",
    ]);
    expect(within(response()).getByLabelText("Invited")).toBeChecked();

    // Another choice replaces both parameters, it does not add to them.
    fireEvent.click(within(response()).getByLabelText("Submitted"));
    await waitFor(() =>
      expect(lastQuery()).toEqual(
        expect.objectContaining({ submitted: "true", invitationStatus: "" }),
      ),
    );
    expect(
      screen.getAllByRole("button", { name: /^Remove filter/ }),
    ).toHaveLength(1);
    fireEvent.click(within(response()).getByLabelText("Not invited yet"));
    await waitFor(() =>
      expect(lastQuery()).toEqual(
        expect.objectContaining({
          submitted: "false",
          invitationStatus: "not_sent",
        }),
      ),
    );
    fireEvent.click(screen.getByLabelText("Left out"));
    await waitFor(() =>
      expect(lastQuery()).toEqual(
        expect.objectContaining({
          submitted: "false",
          invitationStatus: "not_sent",
          included: "false",
        }),
      ),
    );
    expect(screen.getByRole("button", { name: /^Filter/ })).toHaveTextContent(
      "Filter2 active",
    );
    closePopover();

    // Removing the one chip resets both parameters and leaves Results alone.
    fireEvent.click(
      screen.getByRole("button", {
        name: "Remove filter Response: Not invited yet",
      }),
    );
    await waitFor(() =>
      expect(lastQuery()).toEqual(
        expect.objectContaining({
          submitted: "",
          invitationStatus: "",
          included: "false",
          page: 1,
        }),
      ),
    );
    expect(
      screen.queryByRole("button", { name: /^Remove filter Response/ }),
    ).toBeNull();
    expect(
      screen.getByRole("button", { name: "Remove filter Results: Left out" }),
    ).toBeInTheDocument();
  });

  test("Clear all resets the Response filter's two parameters with the rest", async () => {
    await renderPanel();
    await screen.findByText(/^Temp Person/);
    fireEvent.click(screen.getByRole("button", { name: "Filter" }));
    fireEvent.click(
      within(screen.getByRole("group", { name: "Response" })).getByLabelText(
        "Started",
      ),
    );
    await waitFor(() =>
      expect(fetchRoster).toHaveBeenLastCalledWith(
        "ROSTER1",
        expect.objectContaining({
          submitted: "false",
          invitationStatus: "accepted",
        }),
        "token",
      ),
    );
    closePopover();
    fireEvent.click(screen.getByRole("button", { name: "Clear all" }));
    await waitFor(() =>
      expect(fetchRoster).toHaveBeenLastCalledWith(
        "ROSTER1",
        expect.objectContaining({ submitted: "", invitationStatus: "" }),
        "token",
      ),
    );
    expect(screen.queryByRole("list", { name: "Active filters" })).toBeNull();
  });
});
