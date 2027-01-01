/**
 * @jest-environment jsdom
 */

import "@testing-library/jest-dom";

import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import {
  renderDialog,
  dialog,
  button,
  preview,
} from "@/__tests__/components/participants/invitations/send-preview";

describe("SendInvitationsDialog", () => {
  test("prepares the preview before anything can be sent", () => {
    renderDialog({ preview: null });
    expect(dialog()).toHaveTextContent("Step 1 of 2: Review");
    expect(screen.getByRole("status")).toHaveTextContent(
      "Preparing the email preview…",
    );
    expect(screen.queryByRole("list")).toBeNull();
    expect(button("Continue")).toBeDisabled();
  });

  test("lists every non-zero line, shows the email, and sends after a second confirmation", async () => {
    const user = userEvent.setup();
    const { onConfirm } = renderDialog({ preview: preview() });
    const items = within(dialog())
      .getAllByRole("listitem")
      .map((item) => item.textContent);
    expect(items).toEqual([
      "4 will get an invitation now",
      "2 were already invitedEmail them again too",
      "1 has no email of their own and is never emailed",
      "3 are being sent right now",
    ]);
    expect(screen.getByTitle("Email preview")).toHaveAttribute("sandbox", "");
    expect(dialog()).toHaveTextContent("Ada Lovelace <ada@example.com>");
    expect(
      screen.getByText(
        "Shown for Ada Lovelace. Each person gets their own private link.",
      ),
    ).toBeInTheDocument();

    await user.click(button("Continue"));
    expect(
      screen.getByRole("heading", { name: "Send 4 invitations now?" }),
    ).toHaveFocus();
    expect(dialog()).toHaveTextContent(
      "Subject: You're invited to Planning · 4 recipients",
    );
    expect(onConfirm).not.toHaveBeenCalled();
    await user.click(button("Send 4 invitations"));
    expect(onConfirm).toHaveBeenCalledWith({ resend: false });
  });

  test("a line about one person reads in the singular", () => {
    renderDialog({
      preview: preview({ alreadyInvited: 1, noEmail: 2, inFlight: 1 }),
    });
    const items = within(dialog())
      .getAllByRole("listitem")
      .map((item) => item.textContent);
    expect(items).toEqual([
      "4 will get an invitation now",
      "1 was already invitedEmail them again too",
      "2 have no email of their own and are never emailed",
      "1 is being sent right now",
    ]);
  });
});
