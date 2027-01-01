/**
 * @jest-environment jsdom
 */

import "@/__tests__/components/roster/support/roster-mocks";

import "@testing-library/jest-dom";

import { fireEvent, screen, within } from "@testing-library/react";
import { createManagedParticipant } from "@/lib/api/participants";
import { fetchRoster, fetchRosterSchedule } from "@/lib/api/roster";
import {
  resetPanel,
  renderPanel,
} from "@/__tests__/components/roster/support/panel";
import {
  added,
  addedRow,
  openAdd,
} from "@/__tests__/components/roster/support/add";
import {
  scheduleResponse,
  rosterResponse,
  participant,
  second,
} from "@/__tests__/components/roster/support/people";

beforeEach(resetPanel);

describe("RosterPanel adds people", () => {
  test("adds a person without email and opens their schedule", async () => {
    createManagedParticipant.mockResolvedValue({
      participant: { ...added, organizerManaged: true },
      created: true,
      autoInvitedCount: 0,
    });
    fetchRosterSchedule.mockResolvedValue(
      scheduleResponse({
        participant: {
          id: "p-3",
          memberId: "m-3",
          name: "Manual Person",
          version: 1,
        },
      }),
    );
    await renderPanel();
    fetchRoster.mockResolvedValue(
      rosterResponse([
        participant(),
        second,
        { ...addedRow, email: "", organizerManaged: true },
      ]),
    );
    const dialog = await openAdd();
    fireEvent.change(within(dialog).getByLabelText(/^Full name/), {
      target: { value: "Manual Person" },
    });
    fireEvent.click(
      within(dialog).getByLabelText(
        "They have no email. I'll enter their schedule.",
      ),
    );
    fireEvent.click(within(dialog).getByRole("button", { name: "Add" }));
    expect(
      await within(dialog).findByText("Manual Person was added."),
    ).toBeInTheDocument();
    expect(createManagedParticipant).toHaveBeenCalledWith(
      "ROSTER1",
      expect.objectContaining({ email: "", organizerManaged: true }),
      "token",
    );
    fireEvent.click(
      within(dialog).getByRole("button", { name: "Enter their schedule" }),
    );
    expect(
      await screen.findByRole("dialog", {
        name: "Edit Manual Person's schedule",
      }),
    ).toBeInTheDocument();
    expect(fetchRosterSchedule).toHaveBeenCalledWith("ROSTER1", "p-3", "token");
  });
});
