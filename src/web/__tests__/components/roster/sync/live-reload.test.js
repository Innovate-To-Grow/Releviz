/**
 * @jest-environment jsdom
 */

import "@/__tests__/components/roster/support/roster-mocks";

import "@testing-library/jest-dom";

import { act, fireEvent, screen, within } from "@testing-library/react";
import { createRef } from "react";
import { fetchRoster, patchRosterParticipant } from "@/lib/api/roster";
import {
  resetPanel,
  renderPanel,
  openPerson,
  openRowMenu,
  menuItem,
  findToast,
  rowFor,
} from "@/__tests__/components/roster/support/panel";
import {
  rosterResponse,
  participant,
  second,
} from "@/__tests__/components/roster/support/people";

beforeEach(resetPanel);

describe("RosterPanel live sync and ref", () => {
  test("a silent reload keeps the open panel, the selection and hands back its digest", async () => {
    const activity = {
      total: 2,
      submitted: 1,
      changedAt: "2026-08-20T08:00:00Z",
    };
    fetchRoster.mockResolvedValue(
      rosterResponse([participant(), second], { activity }),
    );
    const panel = createRef();
    await renderPanel({ ref: panel });
    await screen.findByText(/^Temp Person/);
    expect(panel.current.activity()).toEqual(activity);
    fireEvent.click(screen.getByLabelText("Select Second Person"));
    const dialog = await openPerson();
    fireEvent.change(within(dialog).getByLabelText(/^Phone/), {
      target: { value: "+1 555 0100" },
    });

    const moved = { total: 2, submitted: 2, changedAt: "2026-08-20T09:00:00Z" };
    let releaseRoster;
    fetchRoster.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          releaseRoster = resolve;
        }),
    );
    let silent;
    act(() => {
      silent = panel.current.refresh("token", { silent: true });
    });
    expect(screen.queryByText("Loading participants…")).not.toBeInTheDocument();
    await act(async () => {
      releaseRoster(
        rosterResponse([participant({ submitted: true, version: 5 }), second], {
          activity: moved,
        }),
      );
      await silent;
    });
    expect(panel.current.activity()).toEqual(moved);
    expect(
      screen.getByText("2 people · 2 submitted · 0 not submitted · 2 groups"),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("dialog", { name: "Temp Person" }),
    ).toBeInTheDocument();
    expect(within(dialog).getByLabelText(/^Phone/)).toHaveValue("+1 555 0100");
    expect(
      screen.getByRole("region", { name: "Selected people" }),
    ).toHaveTextContent("1 selected");

    // A silent failure is the caller's to report; the panel keeps what it
    // has. A listing without a digest clears the digest.
    fetchRoster.mockRejectedValueOnce(new Error("offline"));
    await act(async () => {
      await expect(
        panel.current.refresh("token", { silent: true }),
      ).rejects.toThrow("offline");
    });
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    fetchRoster.mockResolvedValueOnce(rosterResponse([participant()]));
    await act(async () => {
      await panel.current.refresh("token", { silent: true });
    });
    expect(panel.current.activity()).toBeNull();
  });

  test("a reload never moves a row behind a change that landed while it was in flight", async () => {
    fetchRoster.mockResolvedValue(rosterResponse([participant()]));
    const panel = createRef();
    await renderPanel({ ref: panel });
    await screen.findByText(/^Temp Person/);

    let releaseRoster;
    fetchRoster.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          releaseRoster = resolve;
        }),
    );
    let silent;
    act(() => {
      silent = panel.current.refresh("token", { silent: true });
    });
    patchRosterParticipant.mockResolvedValueOnce({
      participant: participant({ included: false, version: 5 }),
    });
    await openRowMenu("Temp Person");
    fireEvent.click(menuItem("Leave out of results"));
    await findToast("Temp Person is left out of the results.");
    await act(async () => {
      releaseRoster(
        rosterResponse([participant({ included: true, version: 4 })]),
      );
      await silent;
    });
    const row = rowFor("Temp Person");
    expect(within(row).getByText("Left out of results")).toBeInTheDocument();

    fetchRoster.mockResolvedValueOnce(
      rosterResponse([participant({ included: true, version: 6 })]),
    );
    await act(async () => {
      await panel.current.refresh("token", { silent: true });
    });
    expect(within(row).queryByText("Left out of results")).toBeNull();
  });
});
