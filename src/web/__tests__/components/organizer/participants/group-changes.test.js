/**
 * @jest-environment jsdom
 */

import "@/__tests__/components/organizer/support/workspace-mocks";

import "@testing-library/jest-dom";

import { act, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { patchRosterParticipant } from "@/lib/api/roster";
import { resetServer } from "@/__tests__/components/organizer/support/server";
import { renderView } from "@/__tests__/components/organizer/support/workspace";
import { event } from "@/__tests__/components/organizer/support/event";

describe("scaled organizer workspace", () => {
  beforeEach(resetServer);

  test("changes a person's groups through the picker and keeps the draft when refused", async () => {
    let refuse;
    patchRosterParticipant.mockImplementationOnce(
      () =>
        new Promise((_resolve, reject) => {
          refuse = reject;
        }),
    );
    renderView();
    await userEvent.click(
      await screen.findByRole("button", { name: /^Ada Faculty/ }),
    );
    const dialog = await screen.findByRole("dialog", { name: "Ada Faculty" });
    await userEvent.click(
      within(dialog).getByRole("button", { name: "+ Add to group" }),
    );
    const picker = await screen.findByRole("dialog", {
      name: "Groups for Ada Faculty",
    });
    expect(within(picker).getByLabelText("Faculty")).toBeChecked();
    await userEvent.click(within(picker).getByLabelText("Faculty"));
    await userEvent.click(
      within(picker).getByRole("button", { name: "Apply" }),
    );
    expect(
      await within(
        within(dialog).getByRole("list", { name: "Groups" }),
      ).findByText("No group"),
    ).toBeInTheDocument();
    expect(patchRosterParticipant).not.toHaveBeenCalled();

    await userEvent.click(within(dialog).getByRole("button", { name: "Save" }));
    await waitFor(() =>
      expect(patchRosterParticipant).toHaveBeenCalledWith(
        event.code,
        "roster-1",
        { removeGroupIds: [11], expectedVersion: 1 },
        "token",
      ),
    );
    await act(async () => {
      refuse(Object.assign(new Error("Not now"), { status: 400 }));
    });

    expect(await within(dialog).findByRole("alert")).toHaveTextContent(
      "Not now",
    );
    // The refused change stays as a draft to retry or discard.
    expect(within(dialog).getByRole("button", { name: "Save" })).toBeEnabled();
    expect(
      within(within(dialog).getByRole("list", { name: "Groups" })).getByText(
        "No group",
      ),
    ).toBeInTheDocument();
  });

  test("serializes rapid changes to one roster row with the latest version", async () => {
    let resolveFirst;
    patchRosterParticipant
      .mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            resolveFirst = resolve;
          }),
      )
      .mockResolvedValueOnce({
        participant: {
          id: "roster-1",
          included: true,
          version: 3,
        },
        resultsRevision: 5,
      });
    renderView();
    const row = (
      await screen.findByRole("rowheader", { name: /Ada Faculty/ })
    ).closest("tr");
    await userEvent.click(
      within(row).getByRole("button", { name: "Actions for Ada Faculty" }),
    );
    await userEvent.click(
      screen.getByRole("menuitem", { name: "Leave out of results" }),
    );
    await waitFor(() =>
      expect(patchRosterParticipant).toHaveBeenCalledTimes(1),
    );

    await userEvent.click(
      within(row).getByRole("button", { name: "Actions for Ada Faculty" }),
    );
    await userEvent.click(
      screen.getByRole("menuitem", { name: "Leave out of results" }),
    );
    expect(patchRosterParticipant).toHaveBeenCalledTimes(1);
    await act(async () => {
      resolveFirst({
        participant: {
          id: "roster-1",
          included: false,
          version: 2,
        },
        resultsRevision: 4,
      });
    });

    await waitFor(() =>
      expect(patchRosterParticipant).toHaveBeenCalledTimes(2),
    );
    // The second click meant "leave out" too (the row still said so), and
    // it goes out against the version the first change came back with.
    expect(patchRosterParticipant.mock.calls[1][2]).toEqual({
      included: false,
      expectedVersion: 2,
    });
  });
});
