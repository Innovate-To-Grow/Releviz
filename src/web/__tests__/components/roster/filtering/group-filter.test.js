/**
 * @jest-environment jsdom
 */

import "@/__tests__/components/roster/support/roster-mocks";

import "@testing-library/jest-dom";

import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { createRosterGroup, fetchRoster } from "@/lib/api/roster";
import {
  resetPanel,
  renderPanel,
  closeButton,
  findToast,
} from "@/__tests__/components/roster/support/panel";
import {
  groupStats,
  event,
} from "@/__tests__/components/roster/support/people";

beforeEach(resetPanel);

describe("RosterPanel search, filters and paging", () => {
  test("filters by group from the popover and manages groups from its footer", async () => {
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
    expect(
      screen.getByRole("button", { name: /^Group: Faculty/ }),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /^Group: Faculty/ }));
    fireEvent.click(screen.getByRole("button", { name: "Manage groups…" }));
    expect(
      await screen.findByRole("dialog", { name: "Groups" }),
    ).toBeInTheDocument();
    fireEvent.click(closeButton("Groups", "Close groups"));
  });

  test("creates a group from the popover with validation and error reporting", async () => {
    createRosterGroup
      .mockRejectedValueOnce(new Error("Taken"))
      .mockResolvedValueOnce({
        group: { id: 13, name: "Staff" },
        groups: [...groupStats, { id: 13, name: "Staff", count: 0 }],
      });
    await renderPanel();
    fireEvent.click(
      await screen.findByRole("button", { name: /^Group: Everyone/ }),
    );
    fireEvent.click(screen.getByRole("button", { name: "+ New group" }));
    const dialog = await screen.findByRole("dialog", { name: "New group" });
    fireEvent.submit(dialog);
    expect(await within(dialog).findByRole("alert")).toHaveTextContent(
      "Enter a group name.",
    );
    fireEvent.change(within(dialog).getByLabelText("Group name"), {
      target: { value: "Staff" },
    });
    fireEvent.click(within(dialog).getByRole("button", { name: "Create" }));
    expect(await within(dialog).findByRole("alert")).toHaveTextContent("Taken");
    fireEvent.click(within(dialog).getByRole("button", { name: "Create" }));
    expect(await findToast("Created group Staff.")).toBeInTheDocument();
    expect(screen.queryByRole("dialog", { name: "New group" })).toBeNull();
    expect(
      screen.getByText("2 people · 1 submitted · 1 not submitted · 3 groups"),
    ).toBeInTheDocument();
    expect(createRosterGroup).toHaveBeenCalledWith(
      "ROSTER1",
      { name: "Staff" },
      "token",
    );

    // Cancelling the dialog leaves nothing behind.
    fireEvent.click(screen.getByRole("button", { name: /^Group: Everyone/ }));
    fireEvent.click(screen.getByRole("button", { name: "+ New group" }));
    fireEvent.click(
      within(
        await screen.findByRole("dialog", { name: "New group" }),
      ).getByRole("button", { name: "Cancel" }),
    );
    expect(screen.queryByRole("dialog", { name: "New group" })).toBeNull();
  });

  test("keeps the new-group dialog closed while the list is read-only", async () => {
    await renderPanel({
      event: { ...event, responseDeadline: "2020-01-01T00:00:00Z" },
    });
    fireEvent.click(
      await screen.findByRole("button", { name: /^Group: Everyone/ }),
    );
    fireEvent.click(screen.getByRole("button", { name: "+ New group" }));
    expect(screen.queryByRole("dialog", { name: "New group" })).toBeNull();
  });
});
