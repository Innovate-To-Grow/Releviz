import { render, screen } from "@testing-library/react";
import EmailSendDialog from "@/components/email/EmailSendDialog";

export const EMAIL = {
  from: "Releviz <noreply@releviz.com>",
  replyTo: "",
  to: "Ada Lovelace <ada@example.com>",
  subject: "You're invited to Planning",
  html: "<!doctype html><p>Hello Ada</p>",
  text: "Hello Ada",
  attachments: [],
};

export function renderDialog(props = {}) {
  const onConfirm = props.onConfirm || jest.fn();
  const onClose = props.onClose || jest.fn();
  const utils = render(
    <div>
      <button type="button">Opener</button>
      <EmailSendDialog
        title="Send invitations"
        recipientCount={3}
        email={EMAIL}
        {...props}
        onConfirm={onConfirm}
        onClose={onClose}
      />
    </div>,
  );
  return { ...utils, onConfirm, onClose };
}

export const dialog = () =>
  screen.getByRole("dialog", { name: "Send invitations" });

export const button = (name) => screen.getByRole("button", { name });

export const queryButton = (name) => screen.queryByRole("button", { name });

export const restoreSendFixtures = () => {
  document.body.style.overflow = "";
};
