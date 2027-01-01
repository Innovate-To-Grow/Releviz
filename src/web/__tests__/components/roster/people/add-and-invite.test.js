/**
 * @jest-environment jsdom
 */

import "@/__tests__/components/roster/support/roster-mocks";

import "@testing-library/jest-dom";

import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { createManagedParticipant } from "@/lib/api/participants";
import {
  fetchRoster,
  fetchRosterSchedule,
  sendRosterInvitations,
} from "@/lib/api/roster";
import {
  resetPanel,
  renderPanel,
} from "@/__tests__/components/roster/support/panel";
import {
  added,
  addedRow,
  openAdd,
  fillAdd,
} from "@/__tests__/components/roster/support/add";
import {
  rosterResponse,
  participant,
  second,
} from "@/__tests__/components/roster/support/people";
import {
  invitationEmail,
  confirmEmail,
} from "@/__tests__/components/roster/support/email";

beforeEach(resetPanel);

describe("RosterPanel adds people", () => {
  test("adds a person, opens them, and queues an invitation when asked", async () => {
    const onDeliveryRequestChange = jest.fn();
    const onResultsInvalidated = jest.fn();
    createManagedParticipant
      .mockResolvedValueOnce({
        participant: added,
        created: true,
        autoInvitedCount: 0,
        deliveryRequest: null,
      })
      .mockResolvedValueOnce({
        participant: added,
        created: true,
        autoInvitedCount: 0,
        deliveryRequest: null,
      })
      .mockResolvedValueOnce({
        participant: added,
        created: false,
        autoInvitedCount: 0,
      });
    await renderPanel({ onDeliveryRequestChange, onResultsInvalidated });
    // Once added, the person is on the reloaded page.
    fetchRoster.mockResolvedValue(
      rosterResponse([participant(), second, addedRow]),
    );
    const dialog = await openAdd();
    fireEvent.change(within(dialog).getByLabelText(/^Full name/), {
      target: { value: "Manual Person" },
    });
    fireEvent.change(within(dialog).getByLabelText(/^Email/), {
      target: { value: "Manual@Example.com" },
    });
    fireEvent.click(within(dialog).getByRole("button", { name: "Add" }));
    await waitFor(() =>
      expect(createManagedParticipant).toHaveBeenCalledWith(
        "ROSTER1",
        {
          name: "Manual Person",
          email: "manual@example.com",
          phone: "",
          organizerManaged: false,
          idempotencyKey: "roster-key",
          sendInvitation: false,
        },
        "token",
      ),
    );
    expect(
      await within(dialog).findByText(
        "Manual Person was added. No invitation was sent.",
      ),
    ).toBeInTheDocument();
    expect(onResultsInvalidated).toHaveBeenCalled();
    expect(onDeliveryRequestChange).not.toHaveBeenCalled();
    expect(fetchRoster).toHaveBeenCalledTimes(2);
    expect(fetchRosterSchedule).not.toHaveBeenCalled();

    // Add and send invitation adds without emailing anyone, then reviews
    // the invitation in the send dialog; the add panel waits behind it.
    sendRosterInvitations
      .mockResolvedValueOnce({
        requestedCount: 1,
        willSend: 1,
        skipped: {},
        email: invitationEmail("Manual Person <manual@example.com>"),
        sample: { name: "Manual Person", email: "manual@example.com" },
      })
      .mockResolvedValueOnce({
        queuedCount: 1,
        skipped: {},
        deliveryRequest: { id: "manual-delivery", recipientCount: 1 },
      });
    fillAdd(dialog);
    fireEvent.click(
      within(dialog).getByRole("button", { name: "Add and send invitation" }),
    );
    const send = await screen.findByRole("dialog", {
      name: "Send invitations",
    });
    expect(createManagedParticipant).toHaveBeenLastCalledWith(
      "ROSTER1",
      expect.objectContaining({ sendInvitation: false }),
      "token",
    );
    expect(sendRosterInvitations).toHaveBeenCalledWith(
      "ROSTER1",
      { participantIds: ["p-3"], preview: true, resend: false },
      "token",
    );
    expect(
      within(dialog).getByText(
        "Manual Person was added. No invitation was sent.",
      ),
    ).toBeInTheDocument();
    await within(send).findByText("1 will get an invitation now");
    confirmEmail(send, "Send 1 invitation");
    expect(
      await within(dialog).findByText(
        "Manual Person was added and their invitation is queued.",
      ),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("dialog", { name: "Send invitations" }),
    ).not.toBeInTheDocument();
    expect(onDeliveryRequestChange).toHaveBeenCalledWith(
      expect.objectContaining({ id: "manual-delivery" }),
    );

    fillAdd(dialog);
    fireEvent.click(within(dialog).getByRole("button", { name: "Add" }));
    expect(
      await within(dialog).findByText(
        "Manual Person is already on the list, so nothing was added.",
      ),
    ).toBeInTheDocument();
    sendRosterInvitations.mockResolvedValue({ willSend: 1, skipped: {} });
    fireEvent.click(
      within(dialog).getByRole("button", { name: "Send invitation" }),
    );
    expect(
      await screen.findByRole("dialog", { name: "Send invitations" }),
    ).toBeInTheDocument();
    expect(sendRosterInvitations).toHaveBeenCalledWith(
      "ROSTER1",
      { participantIds: ["p-3"], preview: true, resend: false },
      "token",
    );
    // Escape closes the send dialog only; the add panel stays.
    fireEvent.keyDown(document, { key: "Escape" });
    await waitFor(() =>
      expect(
        screen.queryByRole("dialog", { name: "Send invitations" }),
      ).not.toBeInTheDocument(),
    );
    expect(
      screen.getByRole("dialog", { name: "Add a person" }),
    ).toBeInTheDocument();
    // Nothing was sent, so the invitation is still on offer.
    expect(
      within(dialog).getByRole("button", { name: "Send invitation" }),
    ).toBeInTheDocument();

    // Open shows the roster row, not the create reply: the address can
    // still change and the person sits among their neighbours.
    fireEvent.click(within(dialog).getByRole("button", { name: "Open" }));
    const panel = await screen.findByRole("dialog", { name: "Manual Person" });
    expect(screen.queryByRole("dialog", { name: "Add a person" })).toBeNull();
    expect(within(panel).getByLabelText(/^Email/)).toBeEnabled();
    expect(within(panel).getByText("3 of 3")).toBeInTheDocument();
  });
});
