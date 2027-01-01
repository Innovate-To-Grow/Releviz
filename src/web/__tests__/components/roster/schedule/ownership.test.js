/**
 * @jest-environment jsdom
 */

import "@/__tests__/components/roster/support/roster-mocks";

import "@testing-library/jest-dom";

import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { updateParticipant } from "@/lib/api/participants";
import { fetchRoster } from "@/lib/api/roster";
import {
  resetPanel,
  renderPanel,
  openEditor,
  findToast,
} from "@/__tests__/components/roster/support/panel";

beforeEach(resetPanel);

describe("RosterPanel schedule drawer", () => {
  test("closes the drawer when the person took over their response", async () => {
    await renderPanel();
    const owned = Object.assign(new Error("Forbidden"), {
      status: 403,
      errorCode: "organizer_edit_participant_owned",
    });
    updateParticipant.mockRejectedValueOnce(owned);
    let dialog = await openEditor();
    fireEvent.click(within(dialog).getByRole("button", { name: "Save draft" }));
    expect(
      await findToast(
        "Temp Person now manages their own response, so you can no longer edit their schedule.",
      ),
    ).toBeInTheDocument();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(fetchRoster).toHaveBeenCalledTimes(2);

    // A backend from before the rename still sends the legacy code.
    updateParticipant.mockRejectedValueOnce(
      Object.assign(new Error("Forbidden"), {
        status: 403,
        code: "organizer_edit_full_account",
      }),
    );
    dialog = await openEditor();
    fireEvent.click(
      within(dialog).getByRole("button", { name: "Submit on behalf" }),
    );
    await waitFor(() =>
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument(),
    );

    // Any other 403 stays inside the drawer.
    updateParticipant.mockRejectedValueOnce(
      Object.assign(new Error("Not allowed."), {
        status: 403,
        errorCode: "event_not_active",
      }),
    );
    dialog = await openEditor();
    fireEvent.click(within(dialog).getByRole("button", { name: "Save draft" }));
    await waitFor(() =>
      expect(within(dialog).getByRole("alert")).toHaveTextContent(
        "Not allowed.",
      ),
    );
    fireEvent.click(within(dialog).getByRole("button", { name: "Cancel" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();

    updateParticipant.mockRejectedValueOnce(
      Object.assign(new Error(""), { status: 500 }),
    );
    dialog = await openEditor();
    fireEvent.click(
      within(dialog).getByRole("button", { name: "Submit on behalf" }),
    );
    await waitFor(() =>
      expect(within(dialog).getByRole("alert")).toHaveTextContent(
        "Unable to save this schedule.",
      ),
    );
  });
});
