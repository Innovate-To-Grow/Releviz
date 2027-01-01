/**
 * @jest-environment jsdom
 */

import "@/__tests__/components/roster/support/roster-mocks";

import "@testing-library/jest-dom";

import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { sendRosterInvitations } from "@/lib/api/roster";
import {
  resetPanel,
  renderPanel,
  findToast,
} from "@/__tests__/components/roster/support/panel";
import { invitationEmail } from "@/__tests__/components/roster/support/email";

beforeEach(resetPanel);

describe("RosterPanel invitations", () => {
  test("previews and sends invitations to the selected people", async () => {
    const onDeliveryRequestChange = jest.fn();
    sendRosterInvitations
      .mockResolvedValueOnce({
        preview: true,
        requestedCount: 2,
        willSend: 1,
        skipped: { alreadyInvited: 1, noEmail: 0, organizer: 0, inFlight: 0 },
        email: invitationEmail("Second Person <second@example.com>"),
        sample: { name: "Second Person", email: "second@example.com" },
      })
      .mockResolvedValueOnce({
        preview: true,
        requestedCount: 2,
        willSend: 2,
        skipped: { alreadyInvited: 0, noEmail: 0, organizer: 0, inFlight: 0 },
        email: invitationEmail("Temp Person <temp@example.com>"),
        sample: { name: "Temp Person", email: "temp@example.com" },
      })
      .mockResolvedValueOnce({
        queuedCount: 2,
        skipped: { alreadyInvited: 0, noEmail: 0 },
        deliveryRequest: { id: "delivery-1", recipientCount: 2 },
      });
    const card = document.createElement("div");
    card.className = "organizer-workspace__delivery";
    document.body.appendChild(card);
    await renderPanel({ onDeliveryRequestChange });
    fireEvent.click(
      await screen.findByLabelText("Select everyone on this page"),
    );
    fireEvent.click(screen.getByRole("button", { name: "Send invitation…" }));
    const dialog = await screen.findByRole("dialog", {
      name: "Send invitations",
    });
    expect(dialog).toHaveTextContent("Preparing the email preview…");
    expect(
      await within(dialog).findByText("1 will get an invitation now"),
    ).toBeInTheDocument();
    expect(sendRosterInvitations).toHaveBeenCalledWith(
      "ROSTER1",
      { participantIds: ["p-1", "p-2"], preview: true, resend: false },
      "token",
    );
    // The review shows exactly what the first recipient gets.
    expect(within(dialog).getByTitle("Email preview")).toHaveAttribute(
      "sandbox",
      "",
    );
    expect(dialog).toHaveTextContent("Second Person <second@example.com>");
    expect(dialog).toHaveTextContent(
      "Shown for Second Person. Each person gets their own private link.",
    );

    // Emailing the already-invited again previews with them counted in.
    fireEvent.click(within(dialog).getByLabelText("Email them again too"));
    expect(
      await within(dialog).findByText(
        "Shown for Temp Person. Each person gets their own private link.",
      ),
    ).toBeInTheDocument();
    expect(sendRosterInvitations).toHaveBeenLastCalledWith(
      "ROSTER1",
      { participantIds: ["p-1", "p-2"], preview: true, resend: true },
      "token",
    );
    // Back and forth reuses both previews.
    fireEvent.click(within(dialog).getByLabelText("Email them again too"));
    expect(dialog).toHaveTextContent("Shown for Second Person.");
    fireEvent.click(within(dialog).getByLabelText("Email them again too"));
    expect(dialog).toHaveTextContent("Shown for Temp Person.");
    expect(sendRosterInvitations).toHaveBeenCalledTimes(2);

    // Nothing is sent until the second, explicit confirmation.
    fireEvent.click(within(dialog).getByRole("button", { name: "Continue" }));
    expect(
      within(dialog).getByRole("heading", { name: "Send 2 invitations now?" }),
    ).toHaveFocus();
    expect(sendRosterInvitations).toHaveBeenCalledTimes(2);
    fireEvent.click(
      within(dialog).getByRole("button", { name: "Send 2 invitations" }),
    );
    await waitFor(() =>
      expect(sendRosterInvitations).toHaveBeenLastCalledWith(
        "ROSTER1",
        {
          participantIds: ["p-1", "p-2"],
          resend: true,
          idempotencyKey: "roster-key",
        },
        "token",
      ),
    );
    expect(await findToast("Queued 2 invitations.")).toBeInTheDocument();
    expect(onDeliveryRequestChange).toHaveBeenCalledWith(
      expect.objectContaining({ id: "delivery-1" }),
    );
    expect(
      screen.queryByRole("region", { name: "Selected people" }),
    ).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "View progress" }));
    expect(HTMLElement.prototype.scrollIntoView).toHaveBeenCalled();
    card.remove();
  });
});
