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
  findToast,
  openEditor,
} from "@/__tests__/components/roster/support/panel";
import {
  scheduleResponse,
  rosterResponse,
  participant,
  event,
} from "@/__tests__/components/roster/support/people";

beforeEach(resetPanel);

describe("RosterPanel schedule drawer", () => {
  test("fills missing schedule arrays and surfaces load errors", async () => {
    await renderPanel();
    fetchRosterSchedule.mockResolvedValueOnce({
      participant: { id: "row", name: "", version: 2 },
      schedule: {},
    });
    fireEvent.click(
      (await screen.findAllByRole("button", { name: "Edit schedule" }))[0],
    );
    const dialog = await screen.findByRole("dialog", {
      name: "Edit Participant's schedule",
    });
    expect(within(dialog).getByTestId("inperson-values")).toHaveTextContent(
      "0,0,0",
    );
    expect(within(dialog).getByTestId("virtual-values")).toHaveTextContent(
      "0,0,0",
    );
    fireEvent.click(within(dialog).getByRole("button", { name: "Cancel" }));

    fetchRosterSchedule.mockRejectedValueOnce(new Error(""));
    fireEvent.click(
      screen.getAllByRole("button", { name: "Edit schedule" })[0],
    );
    expect(
      await findToast("Unable to load Temp Person's schedule."),
    ).toBeInTheDocument();
  });

  test("reloads instead of opening a response the person has claimed since the roster loaded", async () => {
    fetchRosterSchedule.mockResolvedValue(
      scheduleResponse({
        participant: {
          id: "p-1",
          memberId: "m-1",
          name: "Temp Person",
          version: 4,
          accountAccess: "full",
          canOrganizerEditAvailability: false,
        },
      }),
    );
    await renderPanel();
    fireEvent.click(
      (await screen.findAllByRole("button", { name: "Edit schedule" }))[0],
    );
    expect(
      await findToast(
        "Temp Person now manages their own response, so you can no longer edit their schedule.",
      ),
    ).toBeInTheDocument();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(fetchRoster).toHaveBeenCalledTimes(2);
  });

  test("locks editing while responses are closed and labels people who answer themselves", async () => {
    fetchRoster.mockResolvedValue(
      rosterResponse([
        participant(),
        participant({
          id: "p-2",
          name: "Self Managed",
          accountAccess: "full",
          canOrganizerEditAvailability: false,
        }),
      ]),
    );
    await renderPanel({ event: { ...event, status: "closed" } });
    expect(await screen.findByText("Answers themselves")).toBeInTheDocument();
    const dialog = await openEditor();
    expect(within(dialog).getByRole("note")).toHaveTextContent(
      "Availability can only be edited while this event is active.",
    );
    expect(
      within(dialog).getByRole("button", { name: "Save draft" }),
    ).toBeDisabled();
  });
});
