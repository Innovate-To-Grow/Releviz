const { expect } = require("@playwright/test");
const { expectAccessible } = require("../helpers/accessibility");
const { expectNoHorizontalScroll } = require("./overflow");
const { registerAccount, readSession } = require("../helpers/account");
const { createEvent, apiJson } = require("../helpers/events");

// Every organizer email is reviewed in a two-step dialog before it goes
// out. Both steps fit a phone and pass the automated checks, and closing
// the dialog sends nothing.
// The preview frame holds the email itself, not page UI, and is sandboxed
// with scripts off, so axe cannot be injected into it: descending into it
// stalls the scan (WebKit times out). Its title is covered by the unit
// tests; everything around it is checked here.
const EMAIL_FRAME = { exclude: ['iframe[title="Email preview"]'] };

async function reviewEmailOnPhone({ page, request }) {
  const runId = `${Date.now()}-${Math.round(Math.random() * 100_000)}`;
  await registerAccount(
    page,
    `email-review-${runId}@example.com`,
    "Rae",
    "Reviewer",
  );
  const token = (await readSession(page)).access;
  const event = await createEvent(request, token, {
    name: `Email review ${runId}`,
  });
  const inviteeEmail = `invitee-${runId}@example.com`;
  const added = await apiJson(
    request,
    "POST",
    `/events/participants/managed?code=${event.code}`,
    token,
    {
      name: "Ivy Invitee",
      email: inviteeEmail,
      sendInvitation: false,
      idempotencyKey: crypto.randomUUID(),
    },
  );
  expect(added.response.status()).toBe(201);

  await page.goto(`/event?code=${event.code}`);
  const row = page.locator("tr.participants-row", { hasText: "Ivy Invitee" });
  await row.getByRole("button", { name: "Actions for Ivy Invitee" }).click();
  await page
    .getByRole("menuitem", { name: "Send invitation", exact: true })
    .click();
  const dialog = page.getByRole("dialog", { name: "Send invitations" });
  await expect(dialog.getByText("Step 1 of 2: Review")).toBeVisible();
  await expect(dialog.getByText(`Ivy Invitee <${inviteeEmail}>`)).toBeVisible();
  await expect(dialog.locator('iframe[title="Email preview"]')).toBeVisible();
  await expectNoHorizontalScroll(page, "email review at 375px");
  await expectAccessible(page, "email review at 375px", EMAIL_FRAME);

  await dialog.getByRole("tab", { name: "Plain text" }).click();
  await expect(dialog.getByRole("tab", { name: "Plain text" })).toHaveAttribute(
    "aria-selected",
    "true",
  );
  await expectAccessible(page, "email plain text at 375px", EMAIL_FRAME);

  await dialog.getByRole("button", { name: "Continue", exact: true }).click();
  await expect(
    dialog.getByRole("heading", { name: "Send 1 invitation now?" }),
  ).toBeFocused();
  await expectNoHorizontalScroll(page, "email confirmation at 375px");
  await expectAccessible(page, "email confirmation at 375px", EMAIL_FRAME);

  await dialog.getByRole("button", { name: "Close dialog" }).click();
  await expect(dialog).toHaveCount(0);
  const roster = await apiJson(
    request,
    "GET",
    `/events/roster?code=${event.code}`,
    token,
  );
  expect(roster.response.status()).toBe(200);
  expect(roster.payload.participants).toEqual([
    expect.objectContaining({
      email: inviteeEmail,
      invitationStatus: "not_sent",
    }),
  ]);
}

module.exports = { reviewEmailOnPhone };
