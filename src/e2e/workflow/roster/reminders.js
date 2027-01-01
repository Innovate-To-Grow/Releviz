const { expect } = require("@playwright/test");
const { dispatchEmailJobs } = require("../../helpers/backend");
const { latestEmailFor } = require("../../helpers/email");
const {
  reviewEmail,
  continueToConfirm,
  expectDeliveredAsPreviewed,
  findInvitation,
} = require("../../workspace/email");
const {
  participantActions,
  expectToast,
  LIVE_SYNC_TIMEOUT_MS,
} = require("../../workspace/participants");

async function reviewAndSendReminder({ page, fixture, request }) {
  const { eventCode, manualEmail, eventName, organizerSession } = fixture;

  // Reminders go out from the Email menu, which says when the next
  // automatic one is due and counts who would get one now. The review
  // shows the reminder the first of them gets, and a second step confirms.
  await participantActions(page)
    .getByRole("button", { name: "Email", exact: true })
    .click();
  await expect(page.getByRole("menu", { name: "Email" })).toContainText(
    "Next automatic reminder:",
  );
  await page.getByRole("menuitem", { name: "Send reminders (1)…" }).click();
  const reminderDialog = page.getByRole("dialog", {
    name: "Send reminders",
  });
  const reminderPreviewLink = `${new URL(page.url()).origin}/temp-access?code=${eventCode}&invitation=preview`;
  const reminderEnvelope = await reviewEmail(reminderDialog, {
    summary: [
      "1 invited person who hasn't submitted will get a reminder",
      "People never invited, people without an email, and you are skipped.",
    ],
    to: manualEmail,
    subject: `Reminder: share your availability for ${eventName}`,
    attachments: `releviz-${eventCode}-availability.ics`,
    heading: "Availability reminder",
    link: { name: "Share your availability", href: reminderPreviewLink },
    text: ["Reminder:", `Link: ${reminderPreviewLink}`],
  });
  const sendReminder = await continueToConfirm(
    reminderDialog,
    "Remind 1 invited person who hasn't submitted?",
    "Send 1 reminder",
  );
  await expect(reminderDialog).toContainText(
    "Anyone already reminded since the deadline was set isn't emailed again.",
  );
  const reminderStartedAt = Date.now() - 1000;
  await sendReminder.click();
  await expect(reminderDialog).toHaveCount(0);
  await expectToast(page, "Queued 1 reminder.");
  // The background email worker may deliver before the panel renders, so
  // assert the run's size rather than its transient "queued" count.
  const reminderDeliveryProgress = page.getByLabel("Event delivery progress");
  await expect(reminderDeliveryProgress.getByText("1 total")).toBeVisible();
  dispatchEmailJobs();
  await expect(reminderDeliveryProgress.getByText("1 sent")).toBeVisible({
    timeout: LIVE_SYNC_TIMEOUT_MS,
  });
  const reminder = await latestEmailFor(
    manualEmail,
    reminderStartedAt,
    (body) => body.includes("Reminder:") && body.includes("BEGIN:VCALENDAR"),
  );
  expect(reminder).toContain(`/temp-access?code=${eventCode}`);
  expectDeliveredAsPreviewed(reminder, reminderEnvelope, manualEmail);
  expect(reminder).not.toContain("invitation=preview");
  const manualInvitation = await findInvitation(
    request,
    eventCode,
    organizerSession,
    manualEmail,
  );
  expect(manualInvitation.reminderSentAt).toBeTruthy();
  expect(manualInvitation.awaitingReminder).toBe(false);
}

module.exports = { reviewAndSendReminder };
