import { screen, waitFor, within } from "@testing-library/react";

// An email preview as the API renders it for one recipient.

export function previewEmail(overrides = {}) {
  return {
    from: "noreply@releviz.local",
    replyTo: "",
    to: "Ada Lovelace <ada@example.com>",
    subject: "Scale event is confirmed",
    html: "<!doctype html><p>See you there</p>",
    text: "See you there",
    attachments: ["meeting.ics"],
    ...overrides,
  };
}

export const emailDialog = (name) => screen.getByRole("dialog", { name });

// The review's Continue, once its preview has arrived and enabled it.

export async function readyToContinue(dialog) {
  const button = within(dialog).getByRole("button", { name: "Continue" });
  await waitFor(() => expect(button).toBeEnabled());
  return button;
}
