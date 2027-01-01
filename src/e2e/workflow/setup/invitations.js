const { expect } = require("@playwright/test");
const { expectAccessible } = require("../../helpers/accessibility");
const {
  registerAccount,
  loginWithEmailCode,
} = require("../../helpers/account");
const { dispatchEmailJobs } = require("../../helpers/backend");
const { latestEmailFor } = require("../../helpers/email");
const { findInvitation } = require("../../workspace/email");
const { importRoster } = require("../../workspace/participants");

async function openInvitations({ browser, fixture, request }) {
  const {
    participantEmail,
    organizerEmail,
    eventCode,
    organizerSession,
    manualEmail,
  } = fixture;

  const participantContext = await browser.newContext({
    hasTouch: true,
    viewport: { width: 320, height: 720 },
  });
  const participantPage = await participantContext.newPage();
  await registerAccount(
    participantPage,
    participantEmail,
    "Pat",
    "Participant",
  );

  const codeLoginContext = await browser.newContext();
  const codeLoginPage = await codeLoginContext.newPage();
  await loginWithEmailCode(codeLoginPage, participantEmail);
  await codeLoginContext.close();

  const passwordLoginContext = await browser.newContext();
  const passwordLoginPage = await passwordLoginContext.newPage();
  await loginWithEmailCode(passwordLoginPage, organizerEmail);
  await passwordLoginContext.close();

  const inviteStartedAt = Date.now() - 1000;
  const imported = await importRoster(
    request,
    eventCode,
    organizerSession.access,
    "name,email,group,weight,included\n" +
      `Pat Participant,${participantEmail},E2E Group,1,true\n` +
      `Manual Participant,${manualEmail},E2E Group,1,true`,
  );
  expect(imported.receipt).toEqual(
    expect.objectContaining({
      importedCount: 2,
      createdCount: 2,
      updatedCount: 0,
    }),
  );
  expect(imported.autoInvitedCount).toBe(2);
  expect(imported.deliveryRequest).toEqual(
    expect.objectContaining({
      operation: "invitation",
      recipientCount: 2,
      enqueued: 2,
    }),
  );

  dispatchEmailJobs();
  const registeredInvite = await latestEmailFor(
    participantEmail,
    inviteStartedAt,
    (body) =>
      body.includes(`event?code=${eventCode}`) &&
      body.includes("BEGIN:VCALENDAR"),
  );
  expect(registeredInvite).toContain("Share your availability");
  const registeredInvitationLink = registeredInvite
    .match(/^Link: (.+)$/m)?.[1]
    ?.trim();
  expect(registeredInvitationLink).toMatch(
    new RegExp(`/event\\?code=${eventCode}&invitation=[0-9a-f-]+$`, "i"),
  );
  const manualInvite = await latestEmailFor(
    manualEmail,
    inviteStartedAt,
    (body) =>
      body.includes(`/temp-access?code=${eventCode}`) &&
      body.includes("BEGIN:VCALENDAR"),
  );
  expect(manualInvite).toContain("Share your availability");

  const invitationOpenedResponse = participantPage.waitForResponse(
    (response) =>
      response.request().method() === "POST" &&
      response.url().endsWith("/events/invitations/open"),
  );
  await participantPage.goto(registeredInvitationLink);
  expect((await invitationOpenedResponse).ok()).toBe(true);
  await expect(
    participantPage.getByText(/Welcome, Pat Participant/),
  ).toBeVisible();
  await expect(
    participantPage.getByRole("heading", { name: "Join Event" }),
  ).toHaveCount(0);
  const registeredInvitation = await findInvitation(
    request,
    eventCode,
    organizerSession,
    participantEmail,
  );
  expect(registeredInvitation.status).toBe("opened");
  expect(registeredInvitation.openedAt).toBeTruthy();
  expect(registeredInvitation.awaitingReminder).toBe(true);
  await expectAccessible(participantPage, "participant schedule at 320px");

  return { participantPage, participantContext };
}

module.exports = { openInvitations };
