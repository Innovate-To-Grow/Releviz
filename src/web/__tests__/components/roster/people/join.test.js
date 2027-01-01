/**
 * @jest-environment jsdom
 */

import "@/__tests__/components/roster/support/roster-mocks";

import "@testing-library/jest-dom";

import { fireEvent, screen, within } from "@testing-library/react";
import { joinEvent } from "@/lib/api/participants";
import { fetchRoster, fetchRosterSchedule } from "@/lib/api/roster";
import {
  resetPanel,
  renderPanel,
  toast,
  findToast,
} from "@/__tests__/components/roster/support/panel";
import {
  rosterResponse,
  participant,
  scheduleResponse,
} from "@/__tests__/components/roster/support/people";
import { openAdd } from "@/__tests__/components/roster/support/add";

beforeEach(resetPanel);

describe("RosterPanel adds people", () => {
  test("adds the organizer from the panel and opens their schedule", async () => {
    joinEvent
      .mockResolvedValueOnce({ participant: { id: "m-org", name: "Olive" } })
      .mockResolvedValueOnce({})
      .mockRejectedValueOnce(new Error(""));
    fetchRoster.mockResolvedValue(
      rosterResponse([participant()], { organizerOnRoster: false }),
    );
    fetchRosterSchedule.mockResolvedValue(
      scheduleResponse({
        participant: {
          id: "p-org",
          memberId: "m-org",
          name: "Olive",
          isOrganizer: true,
          version: 1,
        },
      }),
    );
    const onResultsInvalidated = jest.fn();
    await renderPanel({ onResultsInvalidated });
    const dialog = await openAdd();
    fireEvent.click(within(dialog).getByRole("button", { name: "Add myself" }));
    expect(
      await screen.findByRole("dialog", { name: "Edit my schedule" }),
    ).toBeInTheDocument();
    expect(joinEvent).toHaveBeenCalledWith("ROSTER1", "token");
    expect(fetchRosterSchedule).toHaveBeenCalledWith(
      "ROSTER1",
      "m-org",
      "token",
    );
    expect(onResultsInvalidated).toHaveBeenCalled();
    expect(
      toast("You're on the list. Your schedule is open."),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));

    // Without a row id there is nothing to open; a failure is a toast.
    const reopened = await openAdd();
    fireEvent.click(
      within(reopened).getByRole("button", { name: "Add myself" }),
    );
    expect(await findToast("You're on the list.")).toBeInTheDocument();
    fireEvent.click(
      within(reopened).getByRole("button", { name: "Add myself" }),
    );
    expect(
      await findToast("Unable to add you as a participant."),
    ).toBeInTheDocument();
  });
});
