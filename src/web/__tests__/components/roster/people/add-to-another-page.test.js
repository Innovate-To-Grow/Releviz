/**
 * @jest-environment jsdom
 */

import "@/__tests__/components/roster/support/roster-mocks";

import "@testing-library/jest-dom";

import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { createManagedParticipant } from "@/lib/api/participants";
import { fetchRosterSchedule, patchRosterParticipant } from "@/lib/api/roster";
import {
  resetPanel,
  renderPanel,
  closeButton,
  findToast,
} from "@/__tests__/components/roster/support/panel";
import {
  added,
  addedRow,
  openAdd,
  fillAdd,
} from "@/__tests__/components/roster/support/add";

beforeEach(resetPanel);

describe("RosterPanel adds people", () => {
  test("fetches the new person's row when the page does not list them, and falls back to the reply", async () => {
    createManagedParticipant.mockResolvedValue({
      participant: added,
      created: true,
      autoInvitedCount: 0,
    });
    fetchRosterSchedule.mockResolvedValueOnce({
      participant: addedRow,
      schedule: {},
    });
    await renderPanel();
    let dialog = await openAdd();
    fillAdd(dialog);
    fireEvent.click(within(dialog).getByRole("button", { name: "Add" }));
    await within(dialog).findByText(
      "Manual Person was added. No invitation was sent.",
    );
    expect(fetchRosterSchedule).toHaveBeenCalledWith("ROSTER1", "m-3", "token");
    fireEvent.click(within(dialog).getByRole("button", { name: "Open" }));
    let panel = await screen.findByRole("dialog", { name: "Manual Person" });
    expect(within(panel).getByLabelText(/^Email/)).toBeEnabled();
    fireEvent.click(closeButton("Manual Person", "Close details"));

    // When the row cannot be read either, the reply stands in, and the
    // panel follows each save so its version stays current.
    fetchRosterSchedule
      .mockRejectedValueOnce(new Error("Not found"))
      .mockResolvedValueOnce({});
    patchRosterParticipant
      .mockResolvedValueOnce({
        participant: { ...addedRow, phone: "+1 555 0100", version: 2 },
      })
      .mockResolvedValueOnce({
        participant: {
          ...addedRow,
          phone: "+1 555 0100",
          weight: 0.5,
          version: 3,
        },
      });
    dialog = await openAdd();
    fillAdd(dialog);
    fireEvent.click(within(dialog).getByRole("button", { name: "Add" }));
    await within(dialog).findByText(
      "Manual Person was added. No invitation was sent.",
    );
    fireEvent.click(within(dialog).getByRole("button", { name: "Open" }));
    panel = await screen.findByRole("dialog", { name: "Manual Person" });
    fireEvent.change(within(panel).getByLabelText(/^Phone/), {
      target: { value: "+1 555 0100" },
    });
    fireEvent.click(within(panel).getByRole("button", { name: "Save" }));
    await waitFor(() =>
      expect(patchRosterParticipant).toHaveBeenLastCalledWith(
        "ROSTER1",
        "m-3",
        { phone: "+1 555 0100", expectedVersion: 1 },
        "token",
      ),
    );
    expect(await findToast("Saved.")).toBeInTheDocument();
    fireEvent.change(within(panel).getByLabelText(/^Weight/), {
      target: { value: "0.5" },
    });
    fireEvent.click(within(panel).getByRole("button", { name: "Save" }));
    await waitFor(() =>
      expect(patchRosterParticipant).toHaveBeenLastCalledWith(
        "ROSTER1",
        "m-3",
        { weight: 0.5, expectedVersion: 2 },
        "token",
      ),
    );
    fireEvent.click(closeButton("Manual Person", "Close details"));

    // A reply without a participant stands in the same way.
    dialog = await openAdd();
    fillAdd(dialog);
    fireEvent.click(within(dialog).getByRole("button", { name: "Add" }));
    await within(dialog).findByText(
      "Manual Person was added. No invitation was sent.",
    );
    fireEvent.click(within(dialog).getByRole("button", { name: "Open" }));
    expect(
      await screen.findByRole("dialog", { name: "Manual Person" }),
    ).toBeInTheDocument();
  });
});
