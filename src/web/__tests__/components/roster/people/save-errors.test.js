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
  openPerson,
  rowFor,
  findToast,
} from "@/__tests__/components/roster/support/panel";
import { participant } from "@/__tests__/components/roster/support/people";

beforeEach(resetPanel);

describe("RosterPanel person panel", () => {
  test("keeps a conflicted draft in the panel and saves it again on the newer version", async () => {
    patchRosterParticipant
      .mockRejectedValueOnce(
        Object.assign(new Error("Conflict"), {
          status: 409,
          participant: participant({ phone: "+1 555 0999", version: 9 }),
        }),
      )
      .mockResolvedValueOnce({
        participant: participant({
          phone: "+1 555 0100",
          weight: 0.5,
          version: 10,
        }),
      });
    await renderPanel();
    const dialog = await openPerson();
    fireEvent.change(within(dialog).getByLabelText(/^Phone/), {
      target: { value: "+1 555 0100" },
    });
    fireEvent.click(within(dialog).getByRole("button", { name: "Save" }));
    expect(await within(dialog).findByRole("alert")).toHaveTextContent(
      "Temp Person was changed in another session, so your change wasn't saved. Save again to apply it on top of the latest values.",
    );
    // The row holds what the server has; the panel keeps the typed values,
    // still unsaved.
    const row = rowFor("Temp Person");
    expect(
      within(row).getByText("temp@example.com · +1 555 0999"),
    ).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Apply again" })).toBeNull();
    expect(within(dialog).getByLabelText(/^Phone/)).toHaveValue("+1 555 0100");
    expect(within(dialog).getByRole("button", { name: "Save" })).toBeEnabled();
    fireEvent.click(within(dialog).getByRole("button", { name: "Cancel" }));
    const discard = await screen.findByRole("dialog", {
      name: "Discard your changes?",
    });
    fireEvent.click(
      within(discard).getByRole("button", { name: "Keep editing" }),
    );

    // A further edit does not lose the conflicted field.
    fireEvent.change(within(dialog).getByLabelText(/^Weight/), {
      target: { value: "0.5" },
    });
    fireEvent.click(within(dialog).getByRole("button", { name: "Save" }));
    await waitFor(() =>
      expect(patchRosterParticipant).toHaveBeenLastCalledWith(
        "ROSTER1",
        "p-1",
        { phone: "+1 555 0100", weight: 0.5, expectedVersion: 9 },
        "token",
      ),
    );
    expect(await findToast("Saved.")).toBeInTheDocument();
    expect(within(dialog).queryByRole("alert")).toBeNull();
    expect(within(dialog).getByRole("button", { name: "Save" })).toBeDisabled();
    expect(
      within(rowFor("Temp Person")).getByText("temp@example.com · +1 555 0100"),
    ).toBeInTheDocument();
  });

  test("keeps other failures inside the panel and lets a conflicted draft be discarded", async () => {
    patchRosterParticipant
      .mockRejectedValueOnce(
        Object.assign(new Error("Bad phone"), { status: 400 }),
      )
      .mockRejectedValueOnce(
        Object.assign(new Error("Conflict"), {
          status: 409,
          participant: participant({ phone: "+1 555 0999", version: 9 }),
        }),
      );
    await renderPanel();
    const dialog = await openPerson();
    fireEvent.change(within(dialog).getByLabelText(/^Phone/), {
      target: { value: "+1 555 0100" },
    });
    fireEvent.click(within(dialog).getByRole("button", { name: "Save" }));
    expect(await within(dialog).findByRole("alert")).toHaveTextContent(
      "Bad phone",
    );
    fireEvent.click(within(dialog).getByRole("button", { name: "Save" }));
    await within(dialog).findByText(/changed in another session/);
    fireEvent.click(within(dialog).getByRole("button", { name: "Cancel" }));
    const discard = await screen.findByRole("dialog", {
      name: "Discard your changes?",
    });
    fireEvent.click(within(discard).getByRole("button", { name: "Discard" }));
    await waitFor(() =>
      expect(
        screen.queryByRole("dialog", { name: "Temp Person" }),
      ).not.toBeInTheDocument(),
    );
    // The row shows what the server holds, with nothing left to apply.
    expect(
      within(rowFor("Temp Person")).getByText("temp@example.com · +1 555 0999"),
    ).toBeInTheDocument();
    expect(screen.queryByText(/changed in another session/)).toBeNull();
    expect(screen.queryByRole("button", { name: "Apply again" })).toBeNull();
  });
});
