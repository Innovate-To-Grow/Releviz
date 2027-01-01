/**
 * @jest-environment jsdom
 */

import "@/__tests__/components/roster/support/roster-mocks";

import "@testing-library/jest-dom";

import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import {
  deleteRosterParticipant,
  patchRosterParticipant,
} from "@/lib/api/roster";
import {
  resetPanel,
  renderPanel,
  openPerson,
  findToast,
} from "@/__tests__/components/roster/support/panel";
import {
  participant,
  groupStats,
} from "@/__tests__/components/roster/support/people";

beforeEach(resetPanel);

describe("RosterPanel person panel", () => {
  test("picks groups for the person, removes them, and opens their schedule", async () => {
    patchRosterParticipant.mockResolvedValue({
      participant: participant({ groups: [{ id: 12, name: "Students" }] }),
    });
    deleteRosterParticipant.mockResolvedValue({ groups: groupStats });
    const onResultsInvalidated = jest.fn();
    await renderPanel({ onResultsInvalidated });
    let dialog = await openPerson();
    fireEvent.click(
      within(dialog).getByRole("button", { name: "+ Add to group" }),
    );
    let picker = await screen.findByRole("dialog", {
      name: "Groups for Temp Person",
    });
    fireEvent.click(within(picker).getByRole("button", { name: "Cancel" }));
    await waitFor(() =>
      expect(
        screen.queryByRole("dialog", { name: "Groups for Temp Person" }),
      ).toBeNull(),
    );
    fireEvent.click(
      within(dialog).getByRole("button", { name: "+ Add to group" }),
    );
    picker = await screen.findByRole("dialog", {
      name: "Groups for Temp Person",
    });
    fireEvent.click(within(picker).getByLabelText("Students"));
    fireEvent.click(within(picker).getByLabelText("Faculty"));
    fireEvent.click(within(picker).getByRole("button", { name: "Apply" }));
    const chips = within(dialog).getByRole("list", { name: "Groups" });
    expect(await within(chips).findByText("Students")).toBeInTheDocument();
    expect(within(chips).queryByText("Faculty")).toBeNull();
    fireEvent.click(within(dialog).getByRole("button", { name: "Save" }));
    await waitFor(() =>
      expect(patchRosterParticipant).toHaveBeenCalledWith(
        "ROSTER1",
        "p-1",
        { addGroupIds: [12], removeGroupIds: [11], expectedVersion: 4 },
        "token",
      ),
    );

    fireEvent.click(
      within(dialog).getByRole("button", { name: "Edit schedule" }),
    );
    await screen.findByRole("dialog", { name: "Edit Temp Person's schedule" });
    expect(screen.queryByRole("dialog", { name: "Temp Person" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));

    dialog = await openPerson();
    fireEvent.click(
      within(dialog).getByRole("button", { name: "Remove from event…" }),
    );
    const confirm = await screen.findByRole("dialog", {
      name: "Remove Temp Person from the event?",
    });
    fireEvent.click(
      within(confirm).getByRole("button", { name: "Remove person" }),
    );
    await waitFor(() =>
      expect(deleteRosterParticipant).toHaveBeenCalledWith(
        "ROSTER1",
        "p-1",
        "token",
      ),
    );
    expect(
      await findToast("Temp Person was removed from the event."),
    ).toBeInTheDocument();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(onResultsInvalidated).toHaveBeenCalled();
  });
});
