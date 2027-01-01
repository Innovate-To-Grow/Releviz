/**
 * @jest-environment jsdom
 */

import "@/__tests__/components/organizer/support/workspace-mocks";

import "@testing-library/jest-dom";

import { resultsAreCurrent } from "@/__tests__/components/results/support/freshness";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { fetchEventResults } from "@/lib/api/events";
import { fetchRoster } from "@/lib/api/roster";
import { resetServer } from "@/__tests__/components/organizer/support/server";
import { renderView } from "@/__tests__/components/organizer/support/workspace";
import { event } from "@/__tests__/components/organizer/support/event";

describe("scaled organizer workspace", () => {
  beforeEach(resetServer);

  test("refreshes the roster when a saved edit reset responses", async () => {
    renderView();
    await screen.findByText("Ada Faculty");
    await resultsAreCurrent(3);
    fetchRoster.mockClear();
    fetchEventResults.mockClear();

    const overviewSection = document.getElementById("organizer-overview");
    await userEvent.click(
      within(overviewSection).getByRole("button", { name: "Edit event" }),
    );
    await userEvent.click(
      within(overviewSection).getByRole("button", {
        name: "Save and reset responses",
      }),
    );

    await waitFor(() => expect(fetchRoster).toHaveBeenCalledTimes(1));
    expect(fetchRoster).toHaveBeenCalledWith(
      event.code,
      expect.objectContaining({ page: 1 }),
      "token",
    );
    await waitFor(() => expect(fetchEventResults).toHaveBeenCalledTimes(1));
  });
});
