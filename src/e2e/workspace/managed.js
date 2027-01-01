const { expect } = require("@playwright/test");
const { assertOrganizerManagedState } = require("../database/accounts");
const { registerAccount, readSession } = require("../helpers/account");
const { fillTextbox } = require("../helpers/controls");
const { apiJson } = require("../helpers/events");
const {
  responseBadge,
  openAddPanel,
  participantRow,
  openPersonPanel,
  importRoster,
} = require("./participants");

async function addManagedPeople({ page, request }) {
  const runId = `${Date.now()}-${Math.round(Math.random() * 100_000)}`;
  const organizerEmail = `managing-organizer-${runId}@example.com`;
  const eventName = `Organizer-managed roster ${runId}`;
  const managedName = "Managed Morgan Junior";
  const managedPhone = "+1 (555) 010-2030";

  await registerAccount(page, organizerEmail, "Morgan", "Manager");
  await page.getByRole("link", { name: "Create New Event" }).click();
  await fillTextbox(page, "Event Name", eventName);
  await page.getByRole("button", { name: "Create Event" }).click();
  await page.waitForURL(/\/event\?code=/);
  const eventCode = new URL(page.url()).searchParams.get("code");
  expect(eventCode).toMatch(/^[A-Z0-9]+$/);
  const organizerSession = await readSession(page);

  // The email can stay blank: the person is filed under the organizer's
  // own address, which never becomes theirs.
  const addPanel = await openAddPanel(page);
  await addPanel.getByRole("textbox", { name: "Full name" }).fill(managedName);
  await addPanel.getByRole("textbox", { name: "Phone" }).fill(managedPhone);
  await addPanel
    .getByRole("checkbox", {
      name: "They have no email. I'll enter their schedule.",
    })
    .check();
  await expect(
    addPanel.getByText(
      "Blank = filed under your account email. They are never emailed.",
    ),
  ).toBeVisible();
  // With no email there is nobody to invite, so that action goes away.
  await expect(
    addPanel.getByRole("button", { name: "Add and send invitation" }),
  ).toHaveCount(0);
  await addPanel.getByRole("button", { name: "Add", exact: true }).click();
  await expect(addPanel.getByText(`${managedName} was added.`)).toBeVisible();
  await expect(
    addPanel.getByRole("button", { name: "Enter their schedule" }),
  ).toBeVisible();
  await addPanel.getByRole("button", { name: "Done" }).click();
  await expect(addPanel).toHaveCount(0);

  const managedRow = participantRow(page, managedName);
  await expect(managedRow).toContainText("No email · you enter their schedule");
  await expect(managedRow).not.toContainText(organizerEmail);
  // One Response column carries the whole person; there is no separate
  // Invitation column, and nobody is invited here.
  const rosterTable = page.locator("table.participants-table");
  await expect(
    rosterTable.getByRole("columnheader", { name: "Response", exact: true }),
  ).toHaveCount(1);
  await expect(
    rosterTable.getByRole("columnheader", { name: "Invitation" }),
  ).toHaveCount(0);
  await expect(responseBadge(managedRow)).toHaveText("Not submitted");
  await expect(
    managedRow.getByRole("button", { name: "Edit schedule" }),
  ).toBeVisible();
  // The phone is kept but never shown on the row; the person panel has it.
  const managedPanel = await openPersonPanel(page, managedName);
  await expect(
    managedPanel.getByText("No email of their own. You enter their schedule."),
  ).toBeVisible();
  await expect(
    managedPanel.getByRole("textbox", { name: "Phone" }),
  ).toHaveValue(managedPhone);
  await expect(
    managedPanel.getByRole("textbox", { name: "Email" }),
  ).toHaveAttribute("placeholder", "Add their email to invite them");
  await managedPanel.getByRole("button", { name: "Cancel" }).click();
  await expect(managedPanel).toHaveCount(0);

  assertOrganizerManagedState({
    code: eventCode,
    organizer_id: organizerSession.user.id,
    organizer_email: organizerEmail,
    names: [managedName],
    phone: managedPhone,
  });

  // A roster import treats a blank email, or the organizer's own address,
  // the same way: people the organizer manages, never invited, even with
  // invitations switched on for the import.
  const imported = await importRoster(
    request,
    eventCode,
    organizerSession.access,
    "name,email,group\n" +
      "Sam No Email,,ALL\n" +
      `Organizer Twin,${organizerEmail},\n`,
  );
  expect(imported.receipt).toEqual(
    expect.objectContaining({ importedCount: 2, createdCount: 2 }),
  );
  expect(imported.autoInvitedCount).toBe(0);
  assertOrganizerManagedState({
    code: eventCode,
    organizer_id: organizerSession.user.id,
    organizer_email: organizerEmail,
    names: [managedName, "Sam No Email", "Organizer Twin"],
    phone: managedPhone,
  });
  const dashboard = await apiJson(
    request,
    "GET",
    "/dashboard/events",
    organizerSession.access,
  );
  expect(dashboard.payload.participating).toEqual([]);
  const samRow = participantRow(page, "Sam No Email");
  await expect(samRow).toContainText("No email", { timeout: 20_000 });
  await expect(responseBadge(samRow)).toHaveText("Not submitted");
  await expect(samRow.locator(".participants-table__groups")).toHaveText(
    "Every group",
  );
  await expect(
    samRow.getByRole("button", { name: "Edit schedule" }),
  ).toBeVisible();
}

module.exports = { addManagedPeople };
