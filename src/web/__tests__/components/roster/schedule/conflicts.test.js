/**
 * @jest-environment jsdom
 */

import "@/__tests__/components/roster/support/roster-mocks";

import "@testing-library/jest-dom";

import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import {
  createManagedParticipant,
  updateParticipant,
} from "@/lib/api/participants";
import {
  fetchRoster,
  fetchRosterSchedule,
  patchRosterParticipant,
} from "@/lib/api/roster";
import {
  resetPanel,
  renderPanel,
  findToast,
  openEditor,
} from "@/__tests__/components/roster/support/panel";
import {
  rosterResponse,
  participant,
  scheduleResponse,
} from "@/__tests__/components/roster/support/people";

beforeEach(resetPanel);

describe("RosterPanel schedule drawer", () => {
  test("falls back to the schedule's own row when it is off the page", async () => {
    fetchRoster.mockResolvedValue(rosterResponse([participant()]));
    // The new person is not on the page, so their row is read by member id.
    fetchRosterSchedule.mockResolvedValue(
      scheduleResponse({
        participant: {
          id: "p-9",
          memberId: "m-9",
          name: "Off Page",
          organizerManaged: true,
          included: false,
          version: 2,
        },
      }),
    );
    createManagedParticipant.mockResolvedValue({
      participant: { id: "m-9", name: "Off Page", organizerManaged: true },
      created: true,
    });
    patchRosterParticipant.mockRejectedValueOnce(new Error("Nope"));
    await renderPanel();
    fireEvent.click(
      (await screen.findAllByRole("button", { name: "+ Add person" }))[0],
    );
    const add = await screen.findByRole("dialog", { name: "Add a person" });
    fireEvent.change(within(add).getByLabelText(/^Full name/), {
      target: { value: "Off Page" },
    });
    fireEvent.click(
      within(add).getByLabelText(
        "They have no email. I'll enter their schedule.",
      ),
    );
    fireEvent.click(within(add).getByRole("button", { name: "Add" }));
    fireEvent.click(
      await within(add).findByRole("button", { name: "Enter their schedule" }),
    );
    const dialog = await screen.findByRole("dialog", {
      name: "Edit Off Page's schedule",
    });
    fireEvent.click(
      within(dialog).getByRole("button", { name: "Count them again" }),
    );
    await waitFor(() =>
      expect(patchRosterParticipant).toHaveBeenCalledWith(
        "ROSTER1",
        "p-9",
        { included: true, expectedVersion: 2 },
        "token",
      ),
    );
    expect(await findToast("Nope")).toBeInTheDocument();
  });

  test("offers the latest response after a version conflict", async () => {
    await renderPanel();
    const conflict = Object.assign(new Error("Conflict"), {
      status: 409,
      participant: {
        name: "Temp Person",
        availabilityInperson: [1, 1, 1],
        version: 9,
      },
    });
    updateParticipant.mockRejectedValueOnce(conflict);
    const dialog = await openEditor();
    fireEvent.click(within(dialog).getByRole("button", { name: "Save draft" }));
    await waitFor(() =>
      expect(within(dialog).getByRole("alert")).toHaveTextContent(
        "This response changed after you opened it. Reload the latest response.",
      ),
    );
    expect(
      within(dialog).getByRole("button", { name: "Save draft" }),
    ).toBeDisabled();
    expect(within(dialog).getByTestId("channel-editor")).toHaveAttribute(
      "data-readonly",
      "true",
    );
    fireEvent.click(
      within(dialog).getByRole("button", { name: "Reload latest response" }),
    );
    expect(within(dialog).getByRole("status")).toHaveTextContent(
      "Latest response loaded.",
    );
    expect(within(dialog).getByTestId("inperson-values")).toHaveTextContent(
      "1,1,1",
    );
    // The conflict carried no virtual array, so the local one is kept.
    expect(within(dialog).getByTestId("virtual-values")).toHaveTextContent(
      "1,0,0",
    );
    updateParticipant.mockResolvedValueOnce({ participant: { version: 10 } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Save draft" }));
    await waitFor(() =>
      expect(updateParticipant).toHaveBeenLastCalledWith(
        "ROSTER1",
        "m-1",
        expect.objectContaining({ expectedVersion: 9 }),
        "token",
      ),
    );
  });
});
