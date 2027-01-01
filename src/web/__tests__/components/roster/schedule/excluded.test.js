/**
 * @jest-environment jsdom
 */

import "@/__tests__/components/roster/support/roster-mocks";

import "@testing-library/jest-dom";

import {
  resetPanel,
  renderPanel,
  openEditor,
  findToast,
} from "@/__tests__/components/roster/support/panel";
import { fetchRoster, patchRosterParticipant } from "@/lib/api/roster";
import {
  rosterResponse,
  participant,
} from "@/__tests__/components/roster/support/people";
import { updateParticipant } from "@/lib/api/participants";
import { within, fireEvent, waitFor } from "@testing-library/react";
beforeEach(resetPanel);

describe("RosterPanel schedule drawer", () => {
  test("submits a left-out person's schedule and counts them again", async () => {
    fetchRoster.mockResolvedValue(
      rosterResponse([participant({ included: false })]),
    );
    patchRosterParticipant.mockResolvedValue({
      participant: participant({ included: true, version: 5 }),
    });
    updateParticipant.mockResolvedValue({
      participant: { submitted: 1, version: 5 },
    });
    await renderPanel();
    const dialog = await openEditor();
    expect(within(dialog).getByRole("status")).toHaveTextContent(
      "Temp Person is left out of the results, so their answers don't count.",
    );
    expect(within(dialog).getByTestId("channel-editor")).toHaveAttribute(
      "data-readonly",
      "false",
    );
    fireEvent.click(
      within(dialog).getByRole("button", { name: "Submit on behalf" }),
    );
    expect(
      await within(dialog).findByText("Schedule submitted."),
    ).toBeInTheDocument();
    expect(updateParticipant.mock.calls[0][2]).toEqual(
      expect.objectContaining({ submitted: 1, expectedVersion: 4 }),
    );
    fireEvent.click(
      within(dialog).getByRole("button", { name: "Count them again" }),
    );
    await waitFor(() =>
      expect(patchRosterParticipant).toHaveBeenCalledWith(
        "ROSTER1",
        "p-1",
        { included: true, expectedVersion: 4 },
        "token",
      ),
    );
    expect(
      await findToast("Temp Person now counts in the results."),
    ).toBeInTheDocument();
    expect(within(dialog).queryByText(/left out of the results/)).toBeNull();
    expect(
      within(dialog).getByRole("button", { name: "Save draft" }),
    ).toBeEnabled();
  });
});
