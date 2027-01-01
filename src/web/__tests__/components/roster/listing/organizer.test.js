/**
 * @jest-environment jsdom
 */

import "@/__tests__/components/roster/support/roster-mocks";

import "@testing-library/jest-dom";

import { fireEvent, screen, within } from "@testing-library/react";
import { fetchRoster, fetchRosterSchedule } from "@/lib/api/roster";
import {
  resetPanel,
  renderPanel,
  openEditor,
  rowFor,
} from "@/__tests__/components/roster/support/panel";
import {
  participant,
  rosterResponse,
  scheduleResponse,
  event,
} from "@/__tests__/components/roster/support/people";

beforeEach(resetPanel);

describe("RosterPanel states", () => {
  test("reads the organizer's own schedule as read-only after the deadline, others still editable", async () => {
    const me = participant({
      id: "p-me",
      memberId: "m-me",
      name: "Olive Organizer",
      isOrganizer: true,
      canOrganizerEditAvailability: false,
    });
    const leftOut = participant({
      id: "p-out",
      memberId: "m-out",
      name: "Left Out",
      included: false,
    });
    fetchRoster.mockResolvedValue(rosterResponse([participant(), leftOut, me]));
    const summaries = {
      "p-me": {
        id: "p-me",
        memberId: "m-me",
        name: "Olive Organizer",
        isOrganizer: true,
        version: 1,
      },
      "p-out": {
        id: "p-out",
        memberId: "m-out",
        name: "Left Out",
        included: false,
        version: 1,
      },
    };
    fetchRosterSchedule.mockImplementation((_code, id) =>
      Promise.resolve(
        scheduleResponse(summaries[id] ? { participant: summaries[id] } : {}),
      ),
    );
    await renderPanel({
      event: { ...event, responseDeadline: "2020-01-01T00:00:00Z" },
    });
    // The roster cannot change, so the left-out banner only offers to show
    // who is left out.
    expect(
      screen.getByRole("button", { name: "Count everyone again" }),
    ).toBeDisabled();
    expect(screen.getByRole("button", { name: "Show them" })).toBeEnabled();

    let dialog = await openEditor("Edit my schedule");
    expect(within(dialog).getByRole("note")).toHaveTextContent(
      "The response deadline has passed, so your own answers can't change.",
    );
    expect(
      within(dialog).getByRole("button", { name: "Submit" }),
    ).toBeDisabled();
    fireEvent.click(within(dialog).getByRole("button", { name: "Cancel" }));

    dialog = await openEditor("Edit schedule");
    expect(within(dialog).queryByRole("note")).not.toBeInTheDocument();
    expect(
      within(dialog).getByRole("button", { name: "Submit on behalf" }),
    ).toBeEnabled();
    fireEvent.click(within(dialog).getByRole("button", { name: "Cancel" }));

    // Counting a left-out person in again is a roster change, so it waits
    // for the deadline to move; their schedule stays editable.
    fireEvent.click(
      within(rowFor("Left Out")).getByRole("button", { name: "Edit schedule" }),
    );
    dialog = await screen.findByRole("dialog", {
      name: "Edit Left Out's schedule",
    });
    expect(within(dialog).getByRole("status")).toHaveTextContent(
      "Left Out is left out of the results, so their answers don't count.",
    );
    expect(
      within(dialog).getByRole("button", { name: "Count them again" }),
    ).toBeDisabled();
    expect(
      within(dialog).getByRole("button", { name: "Submit on behalf" }),
    ).toBeEnabled();
  });
});
