const { expect } = require("@playwright/test");
const { apiJson } = require("../helpers/events");

// The workspace and its delivery card keep themselves current on their own,
// checking every 3 s and easing off to every 15 s while nothing changes, so a
// wait for a change they pick up needs more than the default expect timeout.
const LIVE_SYNC_TIMEOUT_MS = 20_000;

// The Participants section's counts line under its heading.
function participantSummary(page) {
  return page.locator("#organizer-roster .panel__description");
}

// The section's header actions (Email, Import, + Add person). The empty
// state repeats some of these names, so the header is addressed on its own.
function participantActions(page) {
  return page.getByRole("group", { name: "Participant actions" });
}

function participantRow(page, text) {
  return page.locator("tr.participants-row", { hasText: text });
}

// The row's one badge: submitted, or how far its invitation has got.
function responseBadge(row) {
  return row.locator(".participants-table__response");
}

// Waits for a toast in the Participants section, then dismisses it so a
// later toast with the same words is the only match. Toasts sit under an
// open drawer or dialog, so the close is dispatched rather than clicked.
async function expectToast(page, text) {
  const toast = page
    .getByRole("region", { name: "Notifications" })
    .locator(".participants-toast", { hasText: text });
  await expect(toast).toBeVisible();
  await toast.getByRole("button", { name: "Dismiss" }).dispatchEvent("click");
  await expect(toast).toHaveCount(0);
}

async function openAddPanel(page) {
  await participantActions(page)
    .getByRole("button", { name: "+ Add person" })
    .click();
  const panel = page.getByRole("dialog", { name: "Add a person" });
  await expect(panel).toBeVisible();
  return panel;
}

// Adds one person from the open add panel without inviting them. The panel
// stays open, cleared for the next person.
async function addPerson(panel, name, email) {
  await panel.getByRole("textbox", { name: "Full name" }).fill(name);
  await panel.getByRole("textbox", { name: "Email" }).fill(email);
  await panel.getByRole("button", { name: "Add", exact: true }).click();
  await expect(
    panel.getByText(`${name} was added. No invitation was sent.`),
  ).toBeVisible();
}

// The row's name opens the person panel.
async function openPersonPanel(page, name) {
  await participantRow(page, name)
    .getByRole("button", { name: new RegExp(`^${name}`) })
    .click();
  const panel = page.getByRole("dialog", { name, exact: true });
  await expect(panel).toBeVisible();
  return panel;
}

async function importRoster(request, eventCode, token, pastedText) {
  const preview = await apiJson(
    request,
    "POST",
    `/events/roster-imports?code=${eventCode}`,
    token,
    { sourceType: "paste", pastedText },
  );
  expect(preview.response.status()).toBe(201);
  const committed = await apiJson(
    request,
    "POST",
    `/events/roster-imports/${preview.payload.import.id}/commit?code=${eventCode}`,
    token,
    {
      mode: "merge",
      sendInvitations: true,
      idempotencyKey: crypto.randomUUID(),
    },
  );
  expect(committed.response.status()).toBe(201);
  return committed.payload;
}

module.exports = {
  responseBadge,
  LIVE_SYNC_TIMEOUT_MS,
  addPerson,
  expectToast,
  importRoster,
  openAddPanel,
  openPersonPanel,
  participantActions,
  participantRow,
  participantSummary,
};
