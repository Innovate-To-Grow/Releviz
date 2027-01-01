/**
 * @jest-environment jsdom
 */

import "@testing-library/jest-dom";

import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import SendInvitationsDialog from "@/components/participants/actions/SendInvitationsDialog";
import {
  preview,
  renderDialog,
  button,
  email,
  dialog,
} from "@/__tests__/components/participants/invitations/send-preview";

describe("SendInvitationsDialog", () => {
  test("emailing the already-invited again asks for their preview and counts them in", async () => {
    const user = userEvent.setup();
    const base = preview({
      willSend: 0,
      alreadyInvited: 1,
      noEmail: 0,
      inFlight: 0,
      email: null,
      sample: null,
    });
    const { onResendChange, onConfirm, rerender } = renderDialog({
      preview: base,
    });
    expect(screen.getByRole("status")).toHaveTextContent(
      "Nobody in this selection can be invited.",
    );
    expect(button("Continue")).toBeDisabled();
    await user.click(
      screen.getByRole("checkbox", { name: "Email them again too" }),
    );
    expect(onResendChange).toHaveBeenCalledWith(true);

    // The parent re-runs the preview with `resend`; until it answers the
    // checkbox stays and the email is still being prepared.
    const props = {
      onConfirm,
      onClose: jest.fn(),
      onResendChange,
      preview: base,
      resend: true,
    };
    rerender(<SendInvitationsDialog {...props} resendPreview={null} />);
    expect(
      screen.getByRole("checkbox", { name: "Email them again too" }),
    ).toBeChecked();
    expect(screen.getByRole("status")).toHaveTextContent(
      "Preparing the email preview…",
    );
    expect(button("Continue")).toBeDisabled();

    rerender(
      <SendInvitationsDialog
        {...props}
        resendPreview={preview({
          willSend: 1,
          alreadyInvited: 0,
          sample: { name: "", email: "grace@example.com" },
          email: email({ to: "grace@example.com" }),
        })}
      />,
    );
    expect(
      screen.getByText(
        "Shown for grace@example.com. Each person gets their own private link.",
      ),
    ).toBeInTheDocument();
    await user.click(button("Continue"));
    expect(
      screen.getByRole("heading", { name: "Send 1 invitation now?" }),
    ).toBeInTheDocument();
    await user.click(button("Send 1 invitation"));
    expect(onConfirm).toHaveBeenCalledWith({ resend: true });

    // Unchecking goes back to the first preview.
    await user.click(button("Back"));
    await user.click(
      screen.getByRole("checkbox", { name: "Email them again too" }),
    );
    expect(onResendChange).toHaveBeenLastCalledWith(false);
  });

  test("omits zero lines, keeps errors on screen and cancels", async () => {
    const user = userEvent.setup();
    const { onClose, onConfirm } = renderDialog({
      preview: preview({ alreadyInvited: 0, noEmail: 0, inFlight: 0 }),
      error: "Something went wrong.",
    });
    expect(within(dialog()).getAllByRole("listitem")).toHaveLength(1);
    expect(screen.queryByRole("checkbox")).toBeNull();
    expect(screen.getByText("Something went wrong.")).toBeInTheDocument();
    await user.click(button("Cancel"));
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(onConfirm).not.toHaveBeenCalled();
  });

  test("busy locks the send and the resend choice", async () => {
    const user = userEvent.setup();
    const props = {
      onConfirm: jest.fn(),
      onClose: jest.fn(),
      onResendChange: jest.fn(),
      preview: preview({ willSend: 2 }),
    };
    const { rerender } = render(<SendInvitationsDialog {...props} />);
    await user.click(button("Continue"));
    rerender(<SendInvitationsDialog {...props} busy />);
    expect(button("Back")).toBeDisabled();
    expect(button("Send 2 invitations")).toBeDisabled();
    rerender(<SendInvitationsDialog {...props} busy={false} />);
    await user.click(button("Back"));
    rerender(<SendInvitationsDialog {...props} busy />);
    expect(
      screen.getByRole("checkbox", { name: "Email them again too" }),
    ).toBeDisabled();
    expect(button("Cancel")).toBeDisabled();
  });
});
