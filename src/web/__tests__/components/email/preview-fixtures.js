import { screen } from "@testing-library/react";

export const HTML =
  '<!doctype html><html><body><p class="preview-marker">Hello Ada</p><a href="https://example.com/event?invitation=preview">Open the event</a><script>window.previewRan = true;</script></body></html>';

export function email(overrides = {}) {
  return {
    from: "Releviz <noreply@releviz.com>",
    replyTo: "",
    to: "Ada Lovelace <ada@example.com>",
    subject: "You're invited to Planning",
    html: HTML,
    text: "Hello Ada,\n\nOpen the event: https://example.com/event?invitation=preview",
    attachments: [],
    ...overrides,
  };
}

// Label/value pairs of the envelope (a definition list), in order.

export function envelope() {
  return screen.getAllByRole("term").map((term) => {
    const value = term.nextElementSibling;
    expect(value).toHaveRole("definition");
    return [term.textContent, value.textContent];
  });
}
