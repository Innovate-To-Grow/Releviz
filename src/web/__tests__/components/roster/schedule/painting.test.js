/**
 * @jest-environment jsdom
 */

import "@/__tests__/components/roster/support/roster-mocks";

import "@testing-library/jest-dom";

import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { updateParticipant } from "@/lib/api/participants";
import { fetchRoster, fetchRosterSchedule } from "@/lib/api/roster";
import {
  resetPanel,
  renderPanel,
  openEditor,
} from "@/__tests__/components/roster/support/panel";
import {
  event,
  scheduleResponse,
} from "@/__tests__/components/roster/support/people";

beforeEach(resetPanel);

describe("RosterPanel schedule drawer", () => {
  test("pre-selects the Busy brush for an event whose participants start Available", async () => {
    const availableStart = { ...event, startingAvailability: "available" };
    fetchRosterSchedule.mockResolvedValue(
      scheduleResponse({
        schedule: {
          availabilityInperson: [1, 1, 1],
          availabilityVirtual: [1, 1, 1],
          submitted: 0,
          version: 4,
        },
      }),
    );
    await renderPanel({ event: availableStart });
    const dialog = await openEditor();
    const choices = within(dialog).getByRole("group", {
      name: "Availability status",
    });
    expect(
      within(choices).getByRole("button", { name: "Busy" }),
    ).toHaveAttribute("aria-pressed", "true");
    fireEvent.click(
      within(dialog).getByRole("button", { name: "Paint in-person" }),
    );
    expect(within(dialog).getByTestId("inperson-values")).toHaveTextContent(
      "0,1,1",
    );
  });

  test("loads the response, paints, copies channels, saves a draft and reads Close", async () => {
    const { getToken } = await renderPanel();
    updateParticipant.mockResolvedValue({
      participant: {
        availabilityInperson: [1, 1, 0],
        availabilityVirtual: [1, 1, 0],
        submitted: 0,
        version: 5,
      },
    });
    const dialog = await openEditor();
    expect(fetchRosterSchedule).toHaveBeenCalledWith("ROSTER1", "p-1", "token");
    expect(within(dialog).getByTestId("inperson-values")).toHaveTextContent(
      "0,1,0",
    );
    expect(within(dialog).getByTestId("virtual-values")).toHaveTextContent(
      "1,0,0",
    );
    expect(getToken).toHaveBeenCalled();
    expect(within(dialog).queryByLabelText("Event display name")).toBeNull();
    expect(dialog).not.toHaveTextContent("never be silently overwritten");

    fireEvent.click(
      within(dialog).getByRole("button", { name: "Paint in-person" }),
    );
    expect(within(dialog).getByTestId("inperson-values")).toHaveTextContent(
      "1,1,0",
    );
    fireEvent.click(
      within(dialog).getByRole("button", { name: "Paint virtual" }),
    );
    expect(within(dialog).getByTestId("virtual-values")).toHaveTextContent(
      "1,1,0",
    );
    fireEvent.click(within(dialog).getByRole("button", { name: "Busy" }));
    fireEvent.click(
      within(dialog).getByRole("button", { name: "Paint virtual" }),
    );
    expect(within(dialog).getByTestId("virtual-values")).toHaveTextContent(
      "1,0,0",
    );
    fireEvent.click(
      within(dialog).getByRole("button", { name: "Copy in-person to virtual" }),
    );
    expect(within(dialog).getByTestId("virtual-values")).toHaveTextContent(
      "1,1,0",
    );
    fireEvent.click(
      within(dialog).getByRole("button", { name: "Copy virtual to in-person" }),
    );
    expect(within(dialog).getByTestId("inperson-values")).toHaveTextContent(
      "1,1,0",
    );

    fireEvent.click(within(dialog).getByRole("button", { name: "Save draft" }));
    await waitFor(() =>
      expect(within(dialog).getByRole("status")).toHaveTextContent(
        "Draft saved.",
      ),
    );
    expect(updateParticipant).toHaveBeenCalledWith(
      "ROSTER1",
      "m-1",
      {
        name: "Temp Person",
        availabilityInperson: [1, 1, 0],
        availabilityVirtual: [1, 1, 0],
        submitted: 0,
        expectedVersion: 4,
      },
      "token",
    );
    // The roster reloads after a save, and Cancel becomes Close.
    expect(fetchRoster).toHaveBeenCalledTimes(2);
    expect(within(dialog).queryByRole("button", { name: "Cancel" })).toBeNull();
    fireEvent.click(within(dialog).getByRole("button", { name: "Close" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });
});
