/**
 * @jest-environment jsdom
 */

import "@/__tests__/components/roster/support/roster-mocks";

import "@testing-library/jest-dom";

import { fireEvent, screen, within } from "@testing-library/react";
import {
  deleteRosterParticipant,
  fetchRoster,
  patchRosterParticipant,
} from "@/lib/api/roster";
import {
  resetPanel,
  renderPanel,
  openRowMenu,
  menuItem,
  findToast,
  closeButton,
} from "@/__tests__/components/roster/support/panel";

beforeEach(resetPanel);

describe("RosterPanel rows", () => {
  test("reloads when a stale change carries no row, and opens details from the menu", async () => {
    patchRosterParticipant.mockRejectedValueOnce(
      Object.assign(new Error("Stale"), { status: 409 }),
    );
    await renderPanel();
    await openRowMenu("Second Person");
    fireEvent.click(menuItem("Leave out of results"));
    expect(await findToast("Stale")).toBeInTheDocument();
    expect(fetchRoster).toHaveBeenCalledTimes(2);

    await openRowMenu("Second Person");
    fireEvent.click(menuItem("Details"));
    expect(
      await screen.findByRole("dialog", { name: "Second Person" }),
    ).toBeInTheDocument();
    fireEvent.click(closeButton("Second Person", "Close details"));

    await openRowMenu("Second Person");
    fireEvent.click(menuItem("Remove from event…"));
    const confirm = await screen.findByRole("dialog", {
      name: "Remove Second Person from the event?",
    });
    deleteRosterParticipant.mockRejectedValueOnce(new Error(""));
    fireEvent.click(
      within(confirm).getByRole("button", { name: "Remove person" }),
    );
    expect(
      await findToast("Unable to remove Second Person."),
    ).toBeInTheDocument();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });
});
