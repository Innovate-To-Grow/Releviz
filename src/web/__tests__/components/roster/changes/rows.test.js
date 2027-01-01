/**
 * @jest-environment jsdom
 */

import "@/__tests__/components/roster/support/roster-mocks";

import "@testing-library/jest-dom";

import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { patchRosterParticipant } from "@/lib/api/roster";
import {
  resetPanel,
  renderPanel,
  openRowMenu,
  menuItem,
  findToast,
  rowFor,
} from "@/__tests__/components/roster/support/panel";
import { participant } from "@/__tests__/components/roster/support/people";

beforeEach(resetPanel);

describe("RosterPanel rows", () => {
  test("toggles counting from the row menu and reports conflicts and failures", async () => {
    patchRosterParticipant
      .mockResolvedValueOnce({
        participant: participant({ included: false, version: 5 }),
        resultsRevision: 9,
      })
      .mockResolvedValueOnce({
        participant: participant({ included: true, version: 6 }),
      })
      .mockRejectedValueOnce(new Error(""))
      .mockRejectedValueOnce(
        Object.assign(new Error("Conflict"), {
          status: 409,
          participant: participant({ included: false, version: 8 }),
        }),
      )
      .mockResolvedValueOnce({
        participant: participant({ included: false, version: 9 }),
      })
      .mockRejectedValueOnce(
        Object.assign(new Error("Conflict"), {
          status: 409,
          participant: participant({ included: false, version: 11 }),
        }),
      );
    const onResultsInvalidated = jest.fn();
    await renderPanel({ onResultsInvalidated });
    await openRowMenu("Temp Person");
    fireEvent.click(menuItem("Leave out of results"));
    await waitFor(() =>
      expect(patchRosterParticipant).toHaveBeenCalledWith(
        "ROSTER1",
        "p-1",
        { included: false, expectedVersion: 4 },
        "token",
      ),
    );
    expect(
      await findToast("Temp Person is left out of the results."),
    ).toBeInTheDocument();
    expect(onResultsInvalidated).toHaveBeenCalledWith(9);

    await openRowMenu("Temp Person");
    fireEvent.click(menuItem("Count in results"));
    expect(
      await findToast("Temp Person now counts in the results."),
    ).toBeInTheDocument();
    expect(patchRosterParticipant).toHaveBeenLastCalledWith(
      "ROSTER1",
      "p-1",
      { included: true, expectedVersion: 5 },
      "token",
    );

    await openRowMenu("Temp Person");
    fireEvent.click(menuItem("Leave out of results"));
    expect(
      await findToast("Unable to update Temp Person."),
    ).toBeInTheDocument();

    await openRowMenu("Temp Person");
    fireEvent.click(menuItem("Leave out of results"));
    const message =
      "Temp Person was changed in another session, so your change wasn't saved. The latest values are shown.";
    expect(await screen.findByText(message)).toBeInTheDocument();
    const row = rowFor("Temp Person");
    expect(within(row).getByText("Left out of results")).toBeInTheDocument();

    // Apply again re-runs the same change on the version now shown.
    fireEvent.click(
      within(row.nextElementSibling).getByRole("button", {
        name: "Apply again",
      }),
    );
    await waitFor(() =>
      expect(patchRosterParticipant).toHaveBeenLastCalledWith(
        "ROSTER1",
        "p-1",
        { included: false, expectedVersion: 8 },
        "token",
      ),
    );
    expect(await findToast("Temp Person was updated.")).toBeInTheDocument();
    expect(screen.queryByText(message)).toBeNull();

    await openRowMenu("Temp Person");
    fireEvent.click(menuItem("Count in results"));
    expect(await screen.findByText(message)).toBeInTheDocument();
    fireEvent.click(
      within(rowFor("Temp Person").nextElementSibling).getByRole("button", {
        name: "Dismiss",
      }),
    );
    expect(screen.queryByText(message)).toBeNull();
  });
});
