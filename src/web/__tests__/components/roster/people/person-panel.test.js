/**
 * @jest-environment jsdom
 */

import "@/__tests__/components/roster/support/roster-mocks";

import "@testing-library/jest-dom";

import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import {
  patchRosterParticipant,
  sendRosterInvitations,
} from "@/lib/api/roster";
import {
  resetPanel,
  renderPanel,
  openPerson,
  findToast,
  rowFor,
} from "@/__tests__/components/roster/support/panel";
import { participant } from "@/__tests__/components/roster/support/people";

beforeEach(resetPanel);

describe("RosterPanel person panel", () => {
  test("opens a person, moves between people, and saves changed fields", async () => {
    patchRosterParticipant.mockResolvedValue({
      participant: participant({ phone: "+1 555 0100", version: 5 }),
      groups: [
        { id: 11, name: "Faculty", count: 1, weight: 1, included: true },
      ],
    });
    await renderPanel();
    let dialog = await openPerson();
    expect(dialog).toHaveTextContent("1 of 2");
    fireEvent.click(
      within(dialog).getByRole("button", { name: "Next person" }),
    );
    dialog = await screen.findByRole("dialog", { name: "Second Person" });
    expect(dialog).toHaveTextContent("2 of 2");
    fireEvent.click(
      within(dialog).getByRole("button", { name: "Previous person" }),
    );
    dialog = await screen.findByRole("dialog", { name: "Temp Person" });

    fireEvent.change(within(dialog).getByLabelText(/^Phone/), {
      target: { value: "+1 555 0100" },
    });
    fireEvent.click(within(dialog).getByRole("button", { name: "Save" }));
    await waitFor(() =>
      expect(patchRosterParticipant).toHaveBeenCalledWith(
        "ROSTER1",
        "p-1",
        { phone: "+1 555 0100", expectedVersion: 4 },
        "token",
      ),
    );
    expect(await findToast("Saved.")).toBeInTheDocument();
    expect(
      screen.getByRole("dialog", { name: "Temp Person" }),
    ).toBeInTheDocument();
    expect(
      screen.getByText("2 people · 1 submitted · 1 not submitted · 1 group"),
    ).toBeInTheDocument();
    expect(
      within(rowFor("Temp Person")).getByText("temp@example.com · +1 555 0100"),
    ).toBeInTheDocument();

    // A new address has not been invited yet: the toast offers to send.
    sendRosterInvitations.mockResolvedValue({ willSend: 1, skipped: {} });
    patchRosterParticipant.mockResolvedValue({
      participant: participant({
        email: "new@example.com",
        invitationStatus: "not_sent",
        version: 6,
      }),
    });
    fireEvent.change(within(dialog).getByLabelText(/^Email/), {
      target: { value: "new@example.com" },
    });
    fireEvent.click(within(dialog).getByRole("button", { name: "Save" }));
    expect(
      await findToast("Saved. The new address hasn't been invited yet."),
    ).toBeInTheDocument();
    fireEvent.click(
      within(screen.getByRole("region", { name: "Notifications" })).getByRole(
        "button",
        { name: "Send invitation" },
      ),
    );
    expect(
      await screen.findByRole("dialog", { name: "Send invitations" }),
    ).toBeInTheDocument();
    expect(sendRosterInvitations).toHaveBeenCalledWith(
      "ROSTER1",
      { participantIds: ["p-1"], preview: true, resend: false },
      "token",
    );
    // Escape reaches the dialog above the panel only.
    fireEvent.keyDown(document, { key: "Escape" });
    expect(
      screen.queryByRole("dialog", { name: "Send invitations" }),
    ).toBeNull();
    expect(
      screen.getByRole("dialog", { name: "Temp Person" }),
    ).toBeInTheDocument();
  });
});
