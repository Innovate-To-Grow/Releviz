/**
 * @jest-environment jsdom
 */

import "@/__tests__/components/organizer/support/workspace-mocks";

import "@testing-library/jest-dom";

import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createManagedParticipant } from "@/lib/api/participants";
import { fetchRoster } from "@/lib/api/roster";
import { resetServer } from "@/__tests__/components/organizer/support/server";
import {
  renderView,
  openAddPersonPanel,
} from "@/__tests__/components/organizer/support/workspace";
import {
  rosterListing,
  event,
} from "@/__tests__/components/organizer/support/event";

describe("scaled organizer workspace", () => {
  beforeEach(resetServer);

  test("adds a person the organizer manages without typing an email", async () => {
    createManagedParticipant.mockResolvedValueOnce({
      participant: {
        id: "managed-1",
        memberId: "managed-1",
        name: "Managed Person",
        email: "organizer@example.com",
        phone: "+1 555 010 0199",
        accountAccess: "temporary",
        organizerManaged: true,
        canOrganizerEditAvailability: true,
        invitationStatus: "not_sent",
        version: 1,
      },
      created: true,
      restored: false,
      memberCreated: true,
      autoInvitedCount: 0,
      deliveryRequest: {
        id: "managed-delivery",
        operation: "invitation",
        recipientCount: 0,
        delivery: { total: 0, pending: 0, sent: 0 },
      },
    });
    renderView();
    const add = await openAddPersonPanel();
    const managed = within(add.dialog).getByRole("checkbox", {
      name: "They have no email. I'll enter their schedule.",
    });
    expect(managed).not.toBeChecked();
    expect(managed).toHaveAccessibleDescription(
      "Blank = filed under your account email. They are never emailed.",
    );

    await userEvent.click(managed);
    expect(managed).toBeChecked();
    // No address is asked for, and nobody is emailed.
    expect(
      within(add.dialog).queryByRole("textbox", { name: /^Email/ }),
    ).not.toBeInTheDocument();
    expect(
      within(add.dialog).queryByRole("button", {
        name: "Add and send invitation",
      }),
    ).not.toBeInTheDocument();

    await userEvent.type(add.name, "Managed Person");
    await userEvent.type(
      within(add.dialog).getByRole("textbox", { name: /^Phone/ }),
      "+1 555 010 0199",
    );
    fetchRoster.mockResolvedValueOnce(
      rosterListing({
        participants: [
          {
            id: "managed-1",
            memberId: "managed-1",
            name: "Managed Person",
            email: "organizer@example.com",
            phone: "+1 555 010 0199",
            group: "",
            groups: [],
            weight: 1,
            included: true,
            submitted: false,
            accountAccess: "temporary",
            organizerManaged: true,
            canOrganizerEditAvailability: true,
            invitationStatus: "not_sent",
            version: 1,
          },
        ],
      }),
    );
    await userEvent.click(add.submit);

    await waitFor(() =>
      expect(createManagedParticipant).toHaveBeenCalledWith(
        event.code,
        {
          name: "Managed Person",
          email: "",
          phone: "+1 555 010 0199",
          organizerManaged: true,
          idempotencyKey: "request-key",
          sendInvitation: false,
        },
        "token",
      ),
    );
    expect(await within(add.dialog).findByRole("status")).toHaveTextContent(
      "Managed Person was added.",
    );
    expect(
      screen.queryByLabelText("Event delivery progress"),
    ).not.toBeInTheDocument();
    await userEvent.click(
      within(add.dialog).getByRole("button", { name: "Done" }),
    );
    const row = (
      await screen.findByRole("rowheader", { name: /Managed Person/ })
    ).closest("tr");
    // The row never shows the organizer's own address as theirs.
    expect(row).not.toHaveTextContent("organizer@example.com");
    expect(row).toHaveTextContent("No email · you enter their schedule");
    expect(within(row).getByText("Not submitted")).toHaveClass("status-badge");
    expect(
      within(row).getByRole("button", { name: "Edit schedule" }),
    ).toBeEnabled();
  });
});
