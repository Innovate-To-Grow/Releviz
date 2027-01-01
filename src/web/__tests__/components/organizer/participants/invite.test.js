/**
 * @jest-environment jsdom
 */

import "@/__tests__/components/organizer/support/workspace-mocks";

import "@testing-library/jest-dom";

import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createManagedParticipant } from "@/lib/api/participants";
import { sendRosterInvitations } from "@/lib/api/roster";
import { resetServer } from "@/__tests__/components/organizer/support/server";
import {
  renderView,
  openAddPersonPanel,
} from "@/__tests__/components/organizer/support/workspace";
import { event } from "@/__tests__/components/organizer/support/event";

describe("scaled organizer workspace", () => {
  beforeEach(resetServer);

  test("adds an active invitee and invites them only after the email is reviewed", async () => {
    renderView();
    const add = await openAddPersonPanel();
    await userEvent.type(add.name, "Manual Person");
    await userEvent.type(add.email, "manual@example.com");
    await userEvent.click(add.send);

    await waitFor(() =>
      expect(createManagedParticipant).toHaveBeenCalledWith(
        event.code,
        {
          name: "Manual Person",
          email: "manual@example.com",
          phone: "",
          organizerManaged: false,
          idempotencyKey: "request-key",
          sendInvitation: false,
        },
        "token",
      ),
    );
    const review = await screen.findByRole("dialog", {
      name: "Send invitations",
    });
    expect(
      await within(review).findByText("1 will get an invitation now"),
    ).toBeInTheDocument();
    expect(review).toHaveTextContent("Manual Person <manual@example.com>");
    expect(within(add.dialog).getByRole("status")).toHaveTextContent(
      "Manual Person was added. No invitation was sent.",
    );
    await userEvent.click(
      within(review).getByRole("button", { name: "Continue" }),
    );
    await userEvent.click(
      within(review).getByRole("button", { name: "Send 1 invitation" }),
    );
    expect(await within(add.dialog).findByRole("status")).toHaveTextContent(
      "Manual Person was added and their invitation is queued.",
    );
    expect(
      await screen.findByLabelText("Event delivery progress"),
    ).toHaveTextContent("1 queued");
  });

  test("does not claim a new invitation when the participant already exists", async () => {
    createManagedParticipant.mockResolvedValueOnce({
      participant: {
        id: "manual-1",
        name: "Manual Person",
        email: "manual@example.com",
        invitationStatus: "sent",
      },
      created: false,
      autoInvitedCount: 0,
      deliveryRequest: null,
    });
    renderView();
    const add = await openAddPersonPanel();
    await userEvent.type(add.name, "Manual Person");
    await userEvent.type(add.email, "manual@example.com");
    await userEvent.click(add.send);

    expect(await within(add.dialog).findByRole("status")).toHaveTextContent(
      "Manual Person is already on the list, so nothing was added.",
    );
    // They were invited already, so there is nothing to review or send.
    expect(
      screen.queryByRole("dialog", { name: "Send invitations" }),
    ).not.toBeInTheDocument();
    expect(sendRosterInvitations).not.toHaveBeenCalled();
    expect(
      screen.queryByLabelText("Event delivery progress"),
    ).not.toBeInTheDocument();
  });
});
