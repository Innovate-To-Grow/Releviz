/**
 * @jest-environment jsdom
 */

import "@/__tests__/components/roster/support/roster-mocks";

import "@testing-library/jest-dom";

import {
  act,
  fireEvent,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { createRef } from "react";
import { fetchRoster, patchRosterParticipant } from "@/lib/api/roster";
import {
  resetPanel,
  renderPanel,
  openRowMenu,
  menuItem,
  rowFor,
} from "@/__tests__/components/roster/support/panel";
import {
  participant,
  rosterResponse,
} from "@/__tests__/components/roster/support/people";

beforeEach(resetPanel);

describe("RosterPanel live sync and ref", () => {
  test("serializes rapid changes to one row with the latest version", async () => {
    let resolveFirst;
    patchRosterParticipant
      .mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            resolveFirst = resolve;
          }),
      )
      .mockResolvedValueOnce({
        participant: participant({ included: true, version: 3 }),
      });
    await renderPanel();
    await openRowMenu("Temp Person");
    fireEvent.click(menuItem("Leave out of results"));
    await waitFor(() =>
      expect(patchRosterParticipant).toHaveBeenCalledTimes(1),
    );
    await openRowMenu("Temp Person");
    fireEvent.click(menuItem("Leave out of results"));
    expect(patchRosterParticipant).toHaveBeenCalledTimes(1);
    await act(async () => {
      resolveFirst({
        participant: participant({ included: false, version: 2 }),
      });
    });
    await waitFor(() =>
      expect(patchRosterParticipant).toHaveBeenCalledTimes(2),
    );
    expect(patchRosterParticipant.mock.calls[1][2]).toEqual({
      included: false,
      expectedVersion: 2,
    });
  });

  test("recovers a delivery run from the listing and jumps to failed invitations", async () => {
    const onDeliveryRequestChange = jest.fn();
    fetchRoster.mockResolvedValue(
      rosterResponse([participant({ invitationDelivery: "failed" })], {
        latestDeliveryRequest: { id: "recovered", operation: "invitation" },
      }),
    );
    const panel = createRef();
    await renderPanel({ ref: panel, onDeliveryRequestChange });
    await screen.findByText(/^Temp Person/);
    expect(onDeliveryRequestChange).toHaveBeenCalledWith(
      expect.objectContaining({ id: "recovered" }),
    );
    const row = rowFor("Temp Person");
    expect(within(row).getByText("Invite failed")).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText("Search participants"), {
      target: { value: "zed" },
    });
    await waitFor(() =>
      expect(fetchRoster).toHaveBeenLastCalledWith(
        "ROSTER1",
        expect.objectContaining({ search: "zed" }),
        "token",
      ),
    );
    act(() => {
      panel.current.showFailedInvitations();
    });
    await waitFor(() =>
      expect(fetchRoster).toHaveBeenLastCalledWith(
        "ROSTER1",
        expect.objectContaining({
          search: "",
          invitationStatus: "failed",
          page: 1,
        }),
        "token",
      ),
    );
    expect(
      screen.getByRole("button", {
        name: "Remove filter Response: Invite failed",
      }),
    ).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Participants" })).toHaveFocus();
    expect(HTMLElement.prototype.scrollIntoView).toHaveBeenCalled();
  });
});
