/**
 * @jest-environment jsdom
 */

import "@testing-library/jest-dom";

import { useState } from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import EmailSendDialog from "@/components/email/EmailSendDialog";
import {
  restoreSendFixtures,
  renderDialog,
  button,
  dialog,
  queryButton,
  EMAIL,
} from "@/__tests__/components/email/send-fixtures";

describe("EmailSendDialog", () => {
  afterEach(restoreSendFixtures);

  test("Continue moves to Confirm with the default wording, and Back returns", async () => {
    const user = userEvent.setup();
    const { onConfirm } = renderDialog({
      recipientsSummary: <p>Summary line</p>,
    });

    await user.click(button("Continue"));
    expect(screen.getByText("Step 2 of 2: Confirm")).toBeInTheDocument();
    const heading = screen.getByRole("heading", {
      level: 3,
      name: "Send 3 emails now?",
    });
    expect(heading).toHaveFocus();
    expect(dialog()).not.toHaveAttribute("aria-describedby");
    expect(
      screen.getByText(
        "Emails go out right away and can't be recalled. Each person receives the email you just reviewed.",
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByText("Subject: You're invited to Planning · 3 recipients"),
    ).toBeInTheDocument();
    // The review content is gone; nothing has been sent yet.
    expect(screen.queryByTitle("Email preview")).not.toBeInTheDocument();
    expect(screen.queryByText("Summary line")).not.toBeInTheDocument();
    expect(queryButton("Continue")).not.toBeInTheDocument();
    expect(queryButton("Cancel")).not.toBeInTheDocument();
    expect(onConfirm).not.toHaveBeenCalled();

    // Enter on the focused heading does not send.
    await user.keyboard("{Enter}");
    expect(onConfirm).not.toHaveBeenCalled();

    await user.click(button("Back"));
    expect(screen.getByText("Step 1 of 2: Review")).toBeInTheDocument();
    expect(button("Continue")).toHaveFocus();
    expect(screen.getByText("Summary line")).toBeInTheDocument();
    expect(screen.getByTitle("Email preview")).toBeInTheDocument();

    await user.click(button("Continue"));
    await user.click(button("Send 3 emails"));
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });

  test("uses singular wording for one recipient and the caller's wording when given", async () => {
    const user = userEvent.setup();
    const { unmount } = renderDialog({ recipientCount: 1 });
    await user.click(button("Continue"));
    expect(
      screen.getByRole("heading", { name: "Send 1 email now?" }),
    ).toBeInTheDocument();
    expect(
      screen.getByText("Subject: You're invited to Planning · 1 recipient"),
    ).toBeInTheDocument();
    expect(button("Send 1 email")).toBeInTheDocument();
    unmount();

    const { onConfirm } = renderDialog({
      recipientCount: 2,
      confirmTitle: "Send 2 invitations now?",
      confirmBody: <p>Custom body</p>,
      sendLabel: "Send 2 invitations",
    });
    await user.click(button("Continue"));
    expect(
      screen.getByRole("heading", { name: "Send 2 invitations now?" }),
    ).toBeInTheDocument();
    expect(screen.getByText("Custom body")).toBeInTheDocument();
    expect(screen.queryByText(/can't be recalled/)).not.toBeInTheDocument();
    await user.click(button("Send 2 invitations"));
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });

  test("while sending, the dialog cannot be closed or left, and the send button shows progress", async () => {
    const user = userEvent.setup();
    const onConfirm = jest.fn();
    const onClose = jest.fn();
    function Harness() {
      const [busy, setBusy] = useState(false);
      return (
        <EmailSendDialog
          title="Send invitations"
          recipientCount={2}
          email={EMAIL}
          busy={busy}
          onConfirm={() => {
            onConfirm();
            setBusy(true);
          }}
          onClose={onClose}
        />
      );
    }
    render(<Harness />);
    await user.click(button("Continue"));
    await user.click(button("Send 2 emails"));
    expect(onConfirm).toHaveBeenCalledTimes(1);

    const send = button("Send 2 emails");
    expect(send).toHaveAttribute("aria-busy", "true");
    expect(send).toBeDisabled();
    expect(button("Back")).toBeDisabled();
    expect(button("Close dialog")).toBeDisabled();
    fireEvent.keyDown(document, { key: "Escape" });
    fireEvent.mouseDown(document.querySelector(".app-modal-backdrop"));
    expect(onClose).not.toHaveBeenCalled();
    fireEvent.click(send);
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });

  test("Escape, the backdrop and the close button dismiss from either step", async () => {
    const user = userEvent.setup();
    const { onClose } = renderDialog();

    fireEvent.keyDown(document, { key: "Escape" });
    expect(onClose).toHaveBeenCalledTimes(1);

    await user.click(button("Continue"));
    fireEvent.keyDown(document, { key: "Escape" });
    expect(onClose).toHaveBeenCalledTimes(2);
    fireEvent.mouseDown(document.querySelector(".app-modal-backdrop"));
    expect(onClose).toHaveBeenCalledTimes(3);
    await user.click(button("Close dialog"));
    expect(onClose).toHaveBeenCalledTimes(4);
  });
});
