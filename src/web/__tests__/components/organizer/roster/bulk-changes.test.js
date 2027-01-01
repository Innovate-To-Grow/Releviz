/**
 * @jest-environment jsdom
 */

import "@/__tests__/components/organizer/support/workspace-mocks";

import "@testing-library/jest-dom";

import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { fetchRoster, patchRosterBulk } from "@/lib/api/roster";
import { resetServer } from "@/__tests__/components/organizer/support/server";
import { renderView } from "@/__tests__/components/organizer/support/workspace";
import {
  event,
  rosterListing,
} from "@/__tests__/components/organizer/support/event";

describe("scaled organizer workspace", () => {
  beforeEach(resetServer);

  test("applies group weight and counting through one bulk patch from the groups panel", async () => {
    renderView();
    expect(await screen.findByText("Ada Faculty")).toBeInTheDocument();

    await userEvent.click(
      screen.getByRole("button", { name: /^Group: Everyone/ }),
    );
    await userEvent.click(
      screen.getByRole("button", { name: "Manage groups…" }),
    );
    const dialog = await screen.findByRole("dialog", { name: "Groups" });
    fireEvent.change(within(dialog).getByLabelText("Weight for Faculty"), {
      target: { value: "0.4" },
    });
    fireEvent.blur(within(dialog).getByLabelText("Weight for Faculty"));
    await waitFor(() =>
      expect(patchRosterBulk).toHaveBeenCalledWith(
        event.code,
        {
          group: "Faculty",
          updates: { weight: 0.4 },
          idempotencyKey: "request-key",
        },
        "token",
      ),
    );
    await userEvent.click(
      within(dialog).getByLabelText("Count Faculty in the results"),
    );
    await waitFor(() =>
      expect(patchRosterBulk).toHaveBeenLastCalledWith(
        event.code,
        {
          group: "Faculty",
          updates: { included: false },
          idempotencyKey: "request-key",
        },
        "token",
      ),
    );
  });

  test("sets a weight for the selected people from the selection bar", async () => {
    renderView();
    expect(await screen.findByText("Ada Faculty")).toBeInTheDocument();
    await userEvent.click(screen.getByLabelText("Select Ada Faculty"));
    expect(
      screen.getByRole("region", { name: "Selected people" }),
    ).toHaveTextContent("1 selected");
    await userEvent.click(screen.getByRole("button", { name: "More" }));
    await userEvent.click(
      screen.getByRole("menuitem", { name: "Set weight…" }),
    );
    const weightDialog = await screen.findByRole("dialog", {
      name: "Set weight",
    });
    fireEvent.change(within(weightDialog).getByLabelText("Weight"), {
      target: { value: "0.25" },
    });
    await userEvent.click(
      within(weightDialog).getByRole("button", { name: "Apply" }),
    );
    await waitFor(() =>
      expect(patchRosterBulk).toHaveBeenLastCalledWith(
        event.code,
        {
          participantIds: ["roster-1"],
          updates: { weight: 0.25 },
          idempotencyKey: "request-key",
        },
        "token",
      ),
    );
    expect(
      await screen.findByText("Set weight 0.25 for 1 person."),
    ).toBeInTheDocument();
  });

  test("uses an explicit all selector when everyone matching is selected", async () => {
    fetchRoster.mockResolvedValue(
      rosterListing({
        pagination: { page: 1, pageSize: 1, total: 2, pages: 2 },
      }),
    );
    renderView();
    expect(await screen.findByText("Ada Faculty")).toBeInTheDocument();
    await userEvent.click(
      screen.getByLabelText("Select everyone on this page"),
    );
    await userEvent.click(
      screen.getByRole("button", { name: "Select all 2 matching" }),
    );
    await userEvent.click(screen.getByRole("button", { name: "More" }));
    await userEvent.click(
      screen.getByRole("menuitem", { name: "Leave out of results" }),
    );
    await userEvent.click(
      within(
        await screen.findByRole("dialog", { name: "Apply to 2 people?" }),
      ).getByRole("button", { name: "Apply" }),
    );

    await waitFor(() =>
      expect(patchRosterBulk).toHaveBeenCalledWith(
        event.code,
        {
          filter: { all: true },
          updates: { included: false },
          idempotencyKey: "request-key",
        },
        "token",
      ),
    );
  });
});
