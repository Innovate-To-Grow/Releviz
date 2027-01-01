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

  test("shows the server hint when the organizer's own address is typed without the checkbox", async () => {
    createManagedParticipant.mockRejectedValueOnce(
      Object.assign(
        new Error(
          'That is one of your own addresses. Check "No email of their own" to add a person you manage.',
        ),
        { status: 409, errorCode: "organizer_own_email" },
      ),
    );
    renderView();
    const add = await openAddPersonPanel();
    await userEvent.type(add.name, "Managed Person");
    await userEvent.type(add.email, "organizer@example.com");
    await userEvent.click(add.send);

    expect(await within(add.dialog).findByRole("alert")).toHaveTextContent(
      'That is one of your own addresses. Check "No email of their own" to add a person you manage.',
    );
    expect(createManagedParticipant).toHaveBeenCalledWith(
      event.code,
      expect.objectContaining({ organizerManaged: false, phone: "" }),
      "token",
    );
    // The typed values stay for a corrected retry.
    expect(add.name).toHaveValue("Managed Person");
    expect(add.email).toHaveValue("organizer@example.com");
  });

  test("keeps add values and reuses the idempotency key after a failed request", async () => {
    createManagedParticipant
      .mockRejectedValueOnce(new Error("delivery service unavailable"))
      .mockResolvedValueOnce({
        participant: {
          id: "manual-1",
          name: "Manual Person",
          email: "manual@example.com",
        },
        created: true,
        autoInvitedCount: 1,
        deliveryRequest: {
          id: "manual-delivery-retry",
          recipientCount: 1,
          delivery: { total: 1, pending: 1, sent: 0 },
        },
      });
    renderView();
    const add = await openAddPersonPanel();
    await userEvent.type(add.name, "Manual Person");
    await userEvent.type(add.email, "manual@example.com");
    await userEvent.click(add.send);

    expect(await within(add.dialog).findByRole("alert")).toHaveTextContent(
      "delivery service unavailable",
    );
    expect(add.name).toHaveValue("Manual Person");
    expect(add.email).toHaveValue("manual@example.com");
    expect(createManagedParticipant).toHaveBeenCalledTimes(1);

    await userEvent.click(add.send);
    await waitFor(() =>
      expect(createManagedParticipant).toHaveBeenCalledTimes(2),
    );
    expect(createManagedParticipant.mock.calls[0][1].idempotencyKey).toBe(
      "request-key",
    );
    expect(createManagedParticipant.mock.calls[1][1].idempotencyKey).toBe(
      "request-key",
    );
    expect(
      await screen.findByLabelText("Event delivery progress"),
    ).toHaveTextContent("1 queued");
  });
});
