/**
 * @jest-environment jsdom
 */

import "@/__tests__/components/roster/support/roster-mocks";

import "@testing-library/jest-dom";

import { screen } from "@testing-library/react";
import { event } from "@/__tests__/components/roster/support/people";
import {
  resetPanel,
  renderPanel,
} from "@/__tests__/components/roster/support/panel";
import { sendRosterInvitations, fetchRoster } from "@/lib/api/roster";
import {
  invitationEmail,
  confirmEmail,
} from "@/__tests__/components/roster/support/email";
import { fireEvent, within, waitFor } from "@testing-library/react";
import {
  rosterResponse,
  participant,
  second,
} from "@/__tests__/components/roster/support/people";
beforeEach(resetPanel);

describe("RosterPanel invitations", () => {
  test("tells an invite-only organizer that nobody is emailed until they send invitations", async () => {
    sendRosterInvitations
      .mockResolvedValueOnce({
        preview: true,
        requestedCount: 1,
        willSend: 1,
        skipped: { alreadyInvited: 0, noEmail: 0, organizer: 0, inFlight: 0 },
        email: invitationEmail("Second Person <second@example.com>"),
        sample: { name: "Second Person", email: "second@example.com" },
      })
      .mockResolvedValueOnce({
        queuedCount: 1,
        skipped: { alreadyInvited: 0, noEmail: 0 },
        deliveryRequest: { id: "delivery-1", recipientCount: 1 },
      });
    await renderPanel();
    // The default listing has one person who was never invited.
    expect(
      await screen.findByText(
        "1 person hasn't been invited yet. Nobody is emailed until you send invitations.",
      ),
    ).toBeInTheDocument();

    // The action is the Email menu's "invite everyone not invited yet".
    fireEvent.click(screen.getByRole("button", { name: "Send invitations…" }));
    const dialog = await screen.findByRole("dialog", {
      name: "Send invitations",
    });
    await within(dialog).findByText("1 will get an invitation now");
    expect(sendRosterInvitations).toHaveBeenCalledWith(
      "ROSTER1",
      {
        filter: { invitationStatus: "not_sent" },
        preview: true,
        resend: false,
      },
      "token",
    );

    // Once they are invited the notice goes away by itself.
    fetchRoster.mockResolvedValue(
      rosterResponse([participant(), { ...second, invitationStatus: "sent" }]),
    );
    confirmEmail(dialog, "Send 1 invitation");
    await waitFor(() =>
      expect(screen.queryByText(/been invited yet/)).not.toBeInTheDocument(),
    );
  });

  test.each([
    ["an invite-only event", {}, "Not invited"],
    ["an open-link event", { accessMode: "open_link" }, "Not submitted"],
  ])(
    "labels someone who never got an invitation in %s",
    async (_name, overrides, label) => {
      fetchRoster.mockResolvedValue(
        rosterResponse([participant({ invitationStatus: "not_sent" })]),
      );
      await renderPanel({ event: { ...event, ...overrides } });
      const row = document.querySelector("[data-roster-participant-id='p-1']");
      expect(row.querySelector(".status-badge")).toHaveTextContent(label);
    },
  );

  test.each([
    [
      "an open-link event, where the link works without an invitation",
      {},
      { accessMode: "open_link" },
    ],
    ["a closed event", {}, { status: "closed" }],
    [
      "an event whose response deadline has passed",
      {},
      { responseDeadline: "2020-01-01T00:00:00Z" },
    ],
    ["a list where everyone is already invited", { everyoneInvited: true }, {}],
  ])(
    "leaves the not-invited notice out of %s",
    async (_name, options, overrides) => {
      if (options.everyoneInvited) {
        fetchRoster.mockResolvedValue(rosterResponse([participant()]));
      }
      await renderPanel({ event: { ...event, ...overrides } });
      expect(screen.queryByText(/been invited yet/)).not.toBeInTheDocument();
      expect(
        screen.queryByRole("button", { name: "Send invitations…" }),
      ).not.toBeInTheDocument();
    },
  );
});
