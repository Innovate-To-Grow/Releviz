/**
 * @jest-environment jsdom
 */

import "@/__tests__/components/roster/support/roster-mocks";

import "@testing-library/jest-dom";

import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { updateParticipant } from "@/lib/api/participants";
import { fetchRosterSchedule } from "@/lib/api/roster";
import {
  resetPanel,
  renderPanel,
  openEditor,
} from "@/__tests__/components/roster/support/panel";
import { scheduleResponse } from "@/__tests__/components/roster/support/people";

beforeEach(resetPanel);

describe("RosterPanel schedule drawer", () => {
  test("asks before saving a submitted response as a draft, and submits on behalf", async () => {
    fetchRosterSchedule.mockResolvedValue(
      scheduleResponse({
        schedule: {
          availabilityInperson: [0, 1, 0],
          availabilityVirtual: [1, 0, 0],
          submitted: 1,
          version: 4,
        },
      }),
    );
    updateParticipant.mockResolvedValue({
      participant: { submitted: 0, version: 6 },
    });
    await renderPanel();
    const dialog = await openEditor();
    fireEvent.click(within(dialog).getByRole("button", { name: "Save draft" }));
    const confirm = await screen.findByRole("dialog", {
      name: "Save as a draft?",
    });
    expect(confirm).toHaveTextContent(
      "This takes Temp Person's answers out of the results until you submit again.",
    );
    fireEvent.click(within(confirm).getByRole("button", { name: "Cancel" }));
    expect(updateParticipant).not.toHaveBeenCalled();
    fireEvent.click(within(dialog).getByRole("button", { name: "Save draft" }));
    fireEvent.click(
      within(
        await screen.findByRole("dialog", { name: "Save as a draft?" }),
      ).getByRole("button", { name: "Save as draft" }),
    );
    await waitFor(() =>
      expect(within(dialog).getByRole("status")).toHaveTextContent(
        "Draft saved.",
      ),
    );
    expect(updateParticipant.mock.calls[0][2]).toEqual(
      expect.objectContaining({ submitted: 0 }),
    );

    // Now a draft: no confirmation on the next save; submitting works too.
    updateParticipant.mockResolvedValue({
      participant: { submitted: 1, version: 7 },
    });
    fireEvent.click(
      within(dialog).getByRole("button", { name: "Submit on behalf" }),
    );
    await waitFor(() =>
      expect(within(dialog).getByRole("status")).toHaveTextContent(
        "Schedule submitted.",
      ),
    );
    expect(updateParticipant.mock.calls[1][2]).toEqual(
      expect.objectContaining({ submitted: 1, expectedVersion: 6 }),
    );
    expect(within(dialog).getByTestId("inperson-values")).toHaveTextContent(
      "0,1,0",
    );
  });
});
