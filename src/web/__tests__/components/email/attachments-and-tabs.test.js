/**
 * @jest-environment jsdom
 */

import "@testing-library/jest-dom";

import { fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import EmailPreview from "@/components/email/EmailPreview";
import { email, envelope } from "@/__tests__/components/email/preview-fixtures";

describe("EmailPreview", () => {
  test("lists the reply-to address and attachments only when there are any", () => {
    const { rerender } = render(<EmailPreview email={email()} />);
    expect(envelope().map(([label]) => label)).toEqual([
      "From",
      "To",
      "Subject",
    ]);
    expect(document.querySelector(".email-preview__note")).toBeNull();

    rerender(
      <EmailPreview
        email={email({
          replyTo: "Grace Hopper <grace@example.com>",
          attachments: ["meeting.ics", "", "agenda.pdf"],
        })}
      />,
    );
    expect(envelope()).toEqual([
      ["From", "Releviz <noreply@releviz.com>"],
      ["Reply to", "Grace Hopper <grace@example.com>"],
      ["To", "Ada Lovelace <ada@example.com>"],
      ["Subject", "You're invited to Planning"],
      ["Attachments", "meeting.ics, agenda.pdf"],
    ]);

    // A payload without the optional keys still renders the envelope.
    rerender(
      <EmailPreview
        email={{ from: "a@x.com", to: "b@x.com", subject: "Hi", html: "" }}
      />,
    );
    expect(envelope()).toEqual([
      ["From", "a@x.com"],
      ["To", "b@x.com"],
      ["Subject", "Hi"],
    ]);
    expect(screen.getByTitle("Email preview").getAttribute("srcdoc")).toBe("");
  });

  test("switches between the rendered email and the plain-text part", async () => {
    const user = userEvent.setup();
    render(<EmailPreview email={email()} />);

    const tablist = screen.getByRole("tablist", { name: "Email format" });
    const tabs = within(tablist).getAllByRole("tab");
    expect(tabs.map((tab) => tab.textContent)).toEqual(["Email", "Plain text"]);
    const [emailTab, textTab] = tabs;
    expect(emailTab).toHaveAttribute("aria-selected", "true");
    expect(emailTab).toHaveAttribute("tabindex", "0");
    expect(textTab).toHaveAttribute("aria-selected", "false");
    expect(textTab).toHaveAttribute("tabindex", "-1");

    const emailPanel = screen.getByRole("tabpanel", { name: "Email" });
    expect(emailPanel).toContainElement(screen.getByTitle("Email preview"));
    expect(emailTab).toHaveAttribute("aria-controls", emailPanel.id);
    expect(
      screen.queryByRole("tabpanel", { name: "Plain text" }),
    ).not.toBeInTheDocument();

    await user.click(textTab);
    expect(textTab).toHaveAttribute("aria-selected", "true");
    expect(emailTab).toHaveAttribute("aria-selected", "false");
    const textPanel = screen.getByRole("tabpanel", { name: "Plain text" });
    expect(textTab).toHaveAttribute("aria-controls", textPanel.id);
    // The scrolling panel can take focus so keyboard users can scroll it.
    expect(textPanel).toHaveAttribute("tabindex", "0");
    const pre = textPanel.querySelector("pre");
    expect(pre).toHaveClass("email-preview__text");
    expect(pre.textContent).toBe(email().text);
    // The frame stays mounted (so it does not reload) but is hidden.
    expect(screen.getByTitle("Email preview")).not.toBeVisible();
    expect(
      screen.queryByRole("tabpanel", { name: "Email" }),
    ).not.toBeInTheDocument();

    await user.click(emailTab);
    expect(screen.getByTitle("Email preview")).toBeVisible();
  });

  test("arrow keys, Home and End move between the tabs", () => {
    render(<EmailPreview email={email()} />);
    const emailTab = screen.getByRole("tab", { name: "Email" });
    const textTab = screen.getByRole("tab", { name: "Plain text" });
    emailTab.focus();

    fireEvent.keyDown(emailTab, { key: "ArrowRight" });
    expect(textTab).toHaveAttribute("aria-selected", "true");
    expect(textTab).toHaveFocus();

    fireEvent.keyDown(textTab, { key: "ArrowRight" });
    expect(emailTab).toHaveAttribute("aria-selected", "true");
    expect(emailTab).toHaveFocus();

    fireEvent.keyDown(emailTab, { key: "ArrowLeft" });
    expect(textTab).toHaveFocus();

    fireEvent.keyDown(textTab, { key: "Home" });
    expect(emailTab).toHaveFocus();

    fireEvent.keyDown(emailTab, { key: "End" });
    expect(textTab).toHaveFocus();
    expect(textTab).toHaveAttribute("aria-selected", "true");

    // Other keys leave the selection alone.
    const other = fireEvent.keyDown(textTab, { key: "a" });
    expect(other).toBe(true);
    expect(textTab).toHaveAttribute("aria-selected", "true");
  });
});
