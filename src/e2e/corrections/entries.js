const { expect } = require("@playwright/test");
const { registerAccount, readSession } = require("../helpers/account");
const { fillTextbox } = require("../helpers/controls");
const { reviewEmail, continueToConfirm } = require("../workspace/email");
const {
  responseBadge,
  LIVE_SYNC_TIMEOUT_MS,
  openAddPanel,
  addPerson,
  expectToast,
  participantRow,
  openPersonPanel,
} = require("../workspace/participants");

async function enterParticipants({ page }) {
  const runId = `${Date.now()}-${Math.round(Math.random() * 100_000)}`;
  const organizerEmail = `self-organizer-${runId}@example.com`;
  const typoEmail = `ada-${runId}@exmaple.com`;
  const fixedEmail = `ada-${runId}@example.com`;

  await registerAccount(page, organizerEmail, "Owen", "Organizer");
  await page.getByRole("link", { name: "Create New Event" }).click();
  await fillTextbox(page, "Event Name", `Roster corrections ${runId}`);
  await page.getByRole("button", { name: "Create Event" }).click();
  await page.waitForURL(/\/event\?code=/);
  const eventCode = new URL(page.url()).searchParams.get("code");
  const organizerSession = await readSession(page);

  // The add panel stays open between people, so a list is entered in one
  // go. Add and send invitation reviews the new person's invitation first
  // and only sends it once that is confirmed.
  const benEmail = `ben-${runId}@example.com`;
  const addPanel = await openAddPanel(page);
  await addPerson(addPanel, "Ada Typo", typoEmail);
  await addPanel
    .getByRole("textbox", { name: "Full name" })
    .fill("Ben Leaving");
  await addPanel.getByRole("textbox", { name: "Email" }).fill(benEmail);
  await addPanel
    .getByRole("button", { name: "Add and send invitation" })
    .click();
  const benInviteDialog = page.getByRole("dialog", {
    name: "Send invitations",
  });
  await reviewEmail(benInviteDialog, {
    summary: ["1 will get an invitation now"],
    to: `Ben Leaving <${benEmail}>`,
    subject: `Share your availability for Roster corrections ${runId}`,
    heading: "You're invited",
  });
  const sendBenInvitation = await continueToConfirm(
    benInviteDialog,
    "Send 1 invitation now?",
    "Send 1 invitation",
  );
  await sendBenInvitation.click();
  await expect(benInviteDialog).toHaveCount(0);
  await expect(
    addPanel.getByText("Ben Leaving was added and their invitation is queued."),
  ).toBeVisible();
  await expectToast(page, "Queued 1 invitation.");

  // The organizer answers too, under their own account, and is never
  // invited: their row opens straight in the schedule editor.
  await addPanel.getByRole("button", { name: "Add myself" }).click();
  const ownDrawer = page.getByRole("dialog", { name: "Edit my schedule" });
  await expect(ownDrawer).toBeVisible();
  await expect(addPanel).toHaveCount(0);
  await expectToast(page, "You're on the list. Your schedule is open.");
  await expect(ownDrawer.getByText("Your own response")).toBeVisible();
  await ownDrawer.getByRole("button", { name: "Submit", exact: true }).click();
  await expect(ownDrawer.getByText("Schedule submitted.")).toBeVisible();
  // Once a save has landed the footer offers Close instead of Cancel.
  await expect(
    ownDrawer.getByRole("button", { name: "Cancel", exact: true }),
  ).toHaveCount(0);
  await ownDrawer.getByRole("button", { name: "Close", exact: true }).click();
  await expect(ownDrawer).toHaveCount(0);
  const ownRow = participantRow(page, "Owen Organizer");
  await expect(ownRow).toContainText("Owen Organizer (you)");
  await expect(ownRow).toContainText("From your account");
  await expect(responseBadge(ownRow)).toHaveText("Submitted", {
    timeout: LIVE_SYNC_TIMEOUT_MS,
  });
  await expect(
    ownRow.getByRole("button", { name: "Edit my schedule" }),
  ).toBeVisible();
  // Already on the list, the organizer is not offered Add myself again.
  const reopenedAddPanel = await openAddPanel(page);
  await expect(
    reopenedAddPanel.getByRole("button", { name: "Add myself" }),
  ).toHaveCount(0);
  await reopenedAddPanel.getByRole("button", { name: "Done" }).click();
  await expect(reopenedAddPanel).toHaveCount(0);

  // A mistyped address is fixed in the person panel; the row keeps its
  // name and the new address starts uninvited.
  const adaPanel = await openPersonPanel(page, "Ada Typo");
  await adaPanel.getByRole("textbox", { name: "Email" }).fill(fixedEmail);
  await adaPanel.getByRole("button", { name: "Save", exact: true }).click();
  await expectToast(page, "Saved. The new address hasn't been invited yet.");
  await adaPanel.getByRole("button", { name: "Cancel" }).click();
  await expect(adaPanel).toHaveCount(0);
  const adaRow = participantRow(page, "Ada Typo");
  await expect(adaRow).toContainText(fixedEmail);
  await expect(responseBadge(adaRow)).toHaveText("Not invited");

  return {
    adaRow,
    ownRow,
    eventCode,
    organizerSession,
    fixedEmail,
    organizerEmail,
  };
}

module.exports = { enterParticipants };
