/**
 * @jest-environment jsdom
 */

import "@/__tests__/components/roster/support/roster-mocks";

import "@testing-library/jest-dom";

import { fireEvent, screen, within } from "@testing-library/react";
import { sendRosterInvitations } from "@/lib/api/roster";
import {
  resetPanel,
  renderPanel,
  openRowMenu,
  menuItem,
  findToast,
} from "@/__tests__/components/roster/support/panel";
import { confirmEmail } from "@/__tests__/components/roster/support/email";

beforeEach(resetPanel);

describe("RosterPanel invitations", () => {
  test("invites one person from the row menu and reports preview, throttle and send errors", async () => {
    sendRosterInvitations
      .mockRejectedValueOnce(new Error(""))
      .mockResolvedValueOnce({
        requestedCount: 1,
        willSend: 1,
        skipped: {},
      })
      .mockRejectedValueOnce(
        Object.assign(new Error("Slow down"), { status: 429 }),
      )
      .mockResolvedValueOnce({ requestedCount: 1, willSend: 1, skipped: {} })
      .mockRejectedValueOnce(new Error("Mail is down"))
      .mockResolvedValueOnce({
        queuedCount: 0,
        skipped: { alreadyInvited: 0, noEmail: 1 },
        deliveryRequest: { id: "delivery-0", recipientCount: 0 },
      });
    const onDeliveryRequestChange = jest.fn();
    await renderPanel({ onDeliveryRequestChange });
    await openRowMenu("Temp Person");
    fireEvent.click(menuItem("Resend invitation"));
    let dialog = await screen.findByRole("dialog", {
      name: "Send invitations",
    });
    expect(await within(dialog).findByRole("alert")).toHaveTextContent(
      "Unable to check who can be invited.",
    );
    fireEvent.click(within(dialog).getByRole("button", { name: "Cancel" }));

    await openRowMenu("Second Person");
    fireEvent.click(menuItem("Send invitation"));
    dialog = await screen.findByRole("dialog", { name: "Send invitations" });
    await within(dialog).findByText("1 will get an invitation now");
    confirmEmail(dialog, "Send 1 invitation");
    expect(
      await findToast(
        "Too many invitation requests. Try again in a few minutes.",
      ),
    ).toBeInTheDocument();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();

    await openRowMenu("Second Person");
    fireEvent.click(menuItem("Send invitation"));
    dialog = await screen.findByRole("dialog", { name: "Send invitations" });
    await within(dialog).findByText("1 will get an invitation now");
    confirmEmail(dialog, "Send 1 invitation");
    // A failed send stays on the confirmation, where it can be tried again.
    expect(await within(dialog).findByRole("alert")).toHaveTextContent(
      "Mail is down",
    );
    expect(
      within(dialog).getByRole("heading", { name: "Send 1 invitation now?" }),
    ).toBeInTheDocument();
    fireEvent.click(
      within(dialog).getByRole("button", { name: "Send 1 invitation" }),
    );
    expect(
      await findToast("Queued 0 invitations. Skipped 1 without an email."),
    ).toBeInTheDocument();
    expect(onDeliveryRequestChange).not.toHaveBeenCalled();
  });
});
