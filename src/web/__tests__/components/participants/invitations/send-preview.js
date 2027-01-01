import { render, screen } from "@testing-library/react";
import SendInvitationsDialog from "@/components/participants/actions/SendInvitationsDialog";

export function email(overrides = {}) {
  return {
    from: "noreply@releviz.local",
    replyTo: "",
    to: "Ada Lovelace <ada@example.com>",
    subject: "You're invited to Planning",
    html: "<!doctype html><p>Hello Ada</p>",
    text: "Hello Ada",
    attachments: [],
    ...overrides,
  };
}

export function preview(overrides = {}) {
  return {
    willSend: 4,
    alreadyInvited: 2,
    noEmail: 1,
    inFlight: 3,
    organizer: 1,
    total: 11,
    email: email(),
    sample: { name: "Ada Lovelace", email: "ada@example.com" },
    ...overrides,
  };
}

export function renderDialog(props = {}) {
  const onConfirm = jest.fn();
  const onClose = jest.fn();
  const onResendChange = jest.fn();
  const utils = render(
    <SendInvitationsDialog
      onConfirm={onConfirm}
      onClose={onClose}
      onResendChange={onResendChange}
      {...props}
    />,
  );
  return { onConfirm, onClose, onResendChange, ...utils };
}

export const dialog = () =>
  screen.getByRole("dialog", { name: "Send invitations" });

export const button = (name) => screen.getByRole("button", { name });
