const { expect } = require("@playwright/test");
const { apiJson } = require("../helpers/events");

// One line of the email preview's envelope (From, To, Subject, Attachments).
function emailField(dialog, term) {
  return dialog
    .locator(".email-preview__field")
    .filter({
      has: dialog.page().locator("dt").getByText(term, { exact: true }),
    })
    .locator("dd");
}

// Every email the organizer sends goes through one two-step dialog. Step 1
// (Review) says who gets it and shows the email the first of them receives:
// the envelope, the HTML part in a sandboxed frame (no scripts, inert
// links), and the plain-text part, both with a stand-in for that person's
// private link. `expected` lists the summary lines, the envelope, the
// rendered email's heading, call-to-action link, and any notice under it,
// and text in the plain-text part. Nothing has been sent at this point. Returns the envelope
// as shown, to compare with the email that is delivered later.
async function reviewEmail(dialog, expected) {
  await expect(dialog.getByText("Step 1 of 2: Review")).toBeVisible();
  await expect(
    dialog.getByText("Check what people will receive before anything is sent."),
  ).toBeVisible();
  for (const line of expected.summary || []) {
    await expect(dialog.getByText(line, { exact: true })).toBeVisible();
  }
  await expect(emailField(dialog, "From")).not.toBeEmpty();
  await expect(emailField(dialog, "To")).toContainText(expected.to);
  await expect(emailField(dialog, "Subject")).toHaveText(expected.subject);
  if (expected.attachments) {
    await expect(emailField(dialog, "Attachments")).toHaveText(
      expected.attachments,
    );
  }
  const frame = dialog.locator('iframe[title="Email preview"]');
  await expect(frame).toHaveAttribute("sandbox", "");
  const rendered = frame.contentFrame();
  await expect(
    rendered.getByRole("heading", { name: expected.heading }),
  ).toBeVisible();
  if (expected.link) {
    const link = rendered.getByRole("link", {
      name: expected.link.name,
      exact: true,
    });
    await expect(link).toHaveAttribute("href", expected.link.href);
  }
  if (expected.notice) {
    await expect(rendered.getByText(expected.notice)).toBeVisible();
  }
  await dialog.getByRole("tab", { name: "Plain text" }).click();
  const plainText = dialog.locator(".email-preview__text");
  await expect(plainText).toBeVisible();
  for (const part of expected.text || []) {
    await expect(plainText).toContainText(part);
  }
  await dialog.getByRole("tab", { name: "Email", exact: true }).click();
  await expect(frame).toBeVisible();
  return {
    from: (await emailField(dialog, "From").textContent()).trim(),
    to: (await emailField(dialog, "To").textContent()).trim(),
    subject: (await emailField(dialog, "Subject").textContent()).trim(),
    text: await plainText.textContent(),
  };
}

// The line of an email's plain-text part that starts with `label`.
function textLine(text, label) {
  return text.split(/\r?\n/).find((line) => line.startsWith(label)) || null;
}

// Step 2 (Confirm) of the email dialog: Continue moves focus to the
// confirmation question, so a second Enter can't send by accident. Returns
// the send button, which the caller clicks once it is ready to see the
// request.
async function continueToConfirm(dialog, question, sendLabel) {
  await dialog.getByRole("button", { name: "Continue", exact: true }).click();
  await expect(dialog.getByText("Step 2 of 2: Confirm")).toBeVisible();
  await expect(dialog.getByRole("heading", { name: question })).toBeFocused();
  const send = dialog.getByRole("button", { name: sendLabel, exact: true });
  await expect(send).toBeEnabled();
  return send;
}

// A header of a delivered email, with folded lines joined.
function emailHeader(message, name) {
  const prefix = `${name.toLowerCase()}:`;
  const line = message
    .replace(/\r?\n[ \t]+/g, " ")
    .split(/\r?\n/)
    .find((entry) => entry.toLowerCase().startsWith(prefix));
  return line ? line.slice(prefix.length).trim() : null;
}

// The preview showed what the recipient got: the delivered email has the
// same sender and subject, and goes to the address the preview named (shown
// as `Name <address>` when the person's name is known).
function expectDeliveredAsPreviewed(message, envelope, recipient) {
  expect(emailHeader(message, "From")).toBe(envelope.from);
  expect(emailHeader(message, "Subject")).toBe(envelope.subject);
  expect(emailHeader(message, "To")).toBe(recipient);
  const shownAddress = envelope.to.includes("<")
    ? envelope.to.slice(envelope.to.indexOf("<") + 1, -1)
    : envelope.to;
  expect(shownAddress).toBe(recipient);
}

function temporaryAccessPathFromEmail(body) {
  const rawLink = body.match(/Link:\s*(https?:\/\/[^\s<]+)/i)?.[1];
  if (!rawLink)
    throw new Error("No temporary access link found in invitation email");
  const link = new URL(rawLink.replaceAll("&amp;", "&"));
  return `${link.pathname}${link.search}`;
}

async function findInvitation(request, eventCode, organizerSession, email) {
  const invitationState = await apiJson(
    request,
    "GET",
    `/events/invitations?code=${eventCode}`,
    organizerSession.access,
  );
  return invitationState.payload.invitations.find(
    (invitation) => invitation.email === email,
  );
}

module.exports = {
  continueToConfirm,
  expectDeliveredAsPreviewed,
  findInvitation,
  reviewEmail,
  temporaryAccessPathFromEmail,
  textLine,
};
