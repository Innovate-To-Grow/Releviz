/**
 * @jest-environment jsdom
 */

import "@/__tests__/components/organizer/support/workspace-mocks";

import "@testing-library/jest-dom";

import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createManagedParticipant } from "@/lib/api/participants";
import { resetServer } from "@/__tests__/components/organizer/support/server";
import {
  renderView,
  openAddPersonPanel,
} from "@/__tests__/components/organizer/support/workspace";
import { event } from "@/__tests__/components/organizer/support/event";

describe("scaled organizer workspace", () => {
  beforeEach(resetServer);

  test("validates required add-person fields and invalid email locally", async () => {
    renderView();
    const add = await openAddPersonPanel();
    await userEvent.click(add.submit);
    expect(
      await within(add.dialog).findByText("Full name is required."),
    ).toBeInTheDocument();
    expect(
      within(add.dialog).getByText("Email address is required."),
    ).toBeInTheDocument();
    expect(createManagedParticipant).not.toHaveBeenCalled();

    await userEvent.type(add.name, "Manual Person");
    await userEvent.type(add.email, "not-an-email");
    await userEvent.click(add.submit);
    expect(
      await within(add.dialog).findByText("Enter a valid email address."),
    ).toBeInTheDocument();
    expect(createManagedParticipant).not.toHaveBeenCalled();
    await userEvent.click(add.send);
    expect(
      within(add.dialog).getByText("Enter a valid email address."),
    ).toBeInTheDocument();
    expect(createManagedParticipant).not.toHaveBeenCalled();
  });

  test("adds a person without emailing them and keeps the panel open for the next one", async () => {
    createManagedParticipant.mockResolvedValueOnce({
      participant: {
        id: "manual-1",
        memberId: "manual-1",
        name: "Manual Person",
        email: "manual@example.com",
        accountAccess: "temporary",
        canOrganizerEditAvailability: true,
        invitationStatus: "not_sent",
        version: 1,
      },
      created: true,
      memberCreated: true,
      idempotent: false,
      autoInvitedCount: 0,
      deliveryRequest: null,
    });
    renderView();
    const add = await openAddPersonPanel();
    await userEvent.type(add.name, "Manual Person");
    await userEvent.type(add.email, "manual@example.com");
    await userEvent.click(add.submit);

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
    expect(await within(add.dialog).findByRole("status")).toHaveTextContent(
      "Manual Person was added. No invitation was sent.",
    );
    expect(
      screen.queryByLabelText("Event delivery progress"),
    ).not.toBeInTheDocument();
    // The fields clear for the next person and the panel stays open.
    expect(add.name).toHaveValue("");
    expect(add.email).toHaveValue("");
    expect(
      screen.getByRole("dialog", { name: "Add a person" }),
    ).toBeInTheDocument();
  });
});
