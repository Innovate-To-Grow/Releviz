/**
 * @jest-environment jsdom
 */

import "@testing-library/jest-dom";

import { render, screen } from "@testing-library/react";
import EmailPreview from "@/components/email/EmailPreview";
import {
  email,
  envelope,
  HTML,
} from "@/__tests__/components/email/preview-fixtures";

describe("EmailPreview", () => {
  test("renders nothing without an email", () => {
    const { container } = render(<EmailPreview email={null} note="Shown" />);
    expect(container).toBeEmptyDOMElement();
  });

  test("shows the envelope, the note, and the rendered email in an inert frame", () => {
    render(
      <EmailPreview
        email={email()}
        note="Shown for Ada Lovelace. Each person gets their own private link."
      />,
    );

    expect(envelope()).toEqual([
      ["From", "Releviz <noreply@releviz.com>"],
      ["To", "Ada Lovelace <ada@example.com>"],
      ["Subject", "You're invited to Planning"],
    ]);
    expect(
      screen.getByText(
        "Shown for Ada Lovelace. Each person gets their own private link.",
      ),
    ).toHaveClass("email-preview__note");

    const frame = screen.getByTitle("Email preview");
    expect(frame.tagName).toBe("IFRAME");
    // An empty sandbox: no scripts, top-level navigation, popups or forms.
    expect(frame).toHaveAttribute("sandbox", "");
    // The email as sent, with its links pointed at a new window, which the
    // sandbox refuses to open (see the inert-links test).
    expect(frame.getAttribute("srcdoc")).toBe(
      HTML.replace("<html>", '<html><base target="_blank">'),
    );
    expect(frame).not.toHaveAttribute("src");
    expect(frame).toBeVisible();
    // The email's markup stays inside the frame, never in this page's DOM.
    expect(document.querySelector(".preview-marker")).toBeNull();
    expect(screen.queryByText("Hello Ada")).not.toBeInTheDocument();
    expect(
      screen.queryByRole("link", { name: "Open the event" }),
    ).not.toBeInTheDocument();
    expect(window.previewRan).toBeUndefined();
  });

  test("keeps the email's links inert and the frame out of the tab order", () => {
    // Without a target, a link in the sandboxed frame navigates the frame
    // itself to a page that refuses to be framed. With every link opening a
    // new window, which the sandbox (no `allow-popups`) blocks, a click does
    // nothing and nothing is requested.
    const branded =
      '<!doctype html>\n<html lang="en">\n  <HEAD data-x="1">\n    <meta charset="utf-8">\n  </HEAD>\n  <body><a href="https://example.com/event?invitation=preview">Share your availability</a></body>\n</html>';
    const { rerender } = render(
      <EmailPreview email={email({ html: branded })} />,
    );
    const frame = screen.getByTitle("Email preview");
    // First in the head, so it is the base target and the rest of the
    // email is left as it was.
    expect(frame.getAttribute("srcdoc")).toBe(
      branded.replace(
        '<HEAD data-x="1">',
        '<HEAD data-x="1"><base target="_blank">',
      ),
    );
    // Focus never moves into the frame, where the dialog could no longer
    // hear Escape.
    expect(frame).toHaveAttribute("tabindex", "-1");

    // An email with no <head> or <html> still gets the base first.
    const fragments = [
      [
        "<!DOCTYPE html><p>Hi</p>",
        '<!DOCTYPE html><base target="_blank"><p>Hi</p>',
      ],
      ["<p>Hi</p>", '<base target="_blank"><p>Hi</p>'],
      // An element whose name starts with `head` is not the head.
      ["<header>Hi</header>", '<base target="_blank"><header>Hi</header>'],
    ];
    for (const [html, expected] of fragments) {
      rerender(<EmailPreview email={email({ html })} />);
      expect(screen.getByTitle("Email preview").getAttribute("srcdoc")).toBe(
        expected,
      );
    }
  });
});
