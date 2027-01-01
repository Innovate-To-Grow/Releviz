const { expect } = require("@playwright/test");
const { temporaryAccountState } = require("../database/temporary");
const { dispatchEmailJobs } = require("../helpers/backend");
const { latestEmailFor } = require("../helpers/email");
const { apiJson } = require("../helpers/events");
const {
  expectDeliveredAsPreviewed,
  temporaryAccessPathFromEmail,
} = require("../workspace/email");
const {
  responseBadge,
  openPersonPanel,
  LIVE_SYNC_TIMEOUT_MS,
} = require("../workspace/participants");

async function checkSentInvitation({ request, invitation, page, delivery }) {
  const { eventCode, organizerSession, temporaryEmail } = invitation;
  const { invitationStartedAt, invitationEnvelope, eventDeliveryProgress } =
    delivery;

  const createdRoster = await apiJson(
    request,
    "GET",
    `/events/roster?code=${eventCode}`,
    organizerSession.access,
  );
  expect(createdRoster.response.status()).toBe(200);
  const managedParticipant = createdRoster.payload.participants.find(
    (participant) => participant.email === temporaryEmail,
  );
  expect(managedParticipant).toEqual(
    expect.objectContaining({
      accountAccess: "temporary",
      canOrganizerEditAvailability: true,
    }),
  );
  const participantCard = page.locator(
    `[data-roster-participant-id="${managedParticipant.id}"]`,
  );
  await expect(participantCard).toContainText(temporaryEmail);
  await expect(participantCard).toContainText("Weight 0.5");
  // How the row is answered is explained in the person panel.
  const taylorPanel = await openPersonPanel(page, "Temporary Taylor");
  await expect(
    taylorPanel.getByText(
      "Invited by email. Signs in with their link, no account.",
    ),
  ).toBeVisible();
  await taylorPanel.getByRole("button", { name: "Cancel" }).click();
  await expect(taylorPanel).toHaveCount(0);

  const createdState = temporaryAccountState({
    code: eventCode,
    email: temporaryEmail,
  });
  expect(createdState).toEqual(
    expect.objectContaining({
      memberId: managedParticipant.memberId,
      participantCount: 1,
      accessLevel: "temporary",
      contactVerified: false,
      hasUsablePassword: false,
      invitationJobCount: 1,
      userEventVisible: true,
      tempSessionCount: 0,
    }),
  );

  dispatchEmailJobs();
  const invitationEmail = await latestEmailFor(
    temporaryEmail,
    invitationStartedAt,
    (body) => body.includes(`/temp-access?code=${eventCode}`),
  );
  // Taylor got the email the review showed, with a real private link in
  // place of the preview's stand-in.
  expectDeliveredAsPreviewed(
    invitationEmail,
    invitationEnvelope,
    temporaryEmail,
  );
  expect(invitationEmail).not.toContain("invitation=preview");
  expect(invitationEmail).toContain(
    "It is private to you and only grants access to this event, so please do not forward it.",
  );
  expect(invitationEmail).not.toMatch(/six-digit|verification code/i);
  await expect(eventDeliveryProgress.getByText("1 sent")).toBeVisible({
    timeout: LIVE_SYNC_TIMEOUT_MS,
  });
  await expect(responseBadge(participantCard)).toHaveText("Invited", {
    timeout: LIVE_SYNC_TIMEOUT_MS,
  });
  const sentRoster = await apiJson(
    request,
    "GET",
    `/events/roster?code=${eventCode}`,
    organizerSession.access,
  );
  expect(sentRoster.response.status()).toBe(200);
  expect(
    sentRoster.payload.participants.find(
      (participant) => participant.id === managedParticipant.id,
    )?.invitationStatus,
  ).toBe("sent");
  const accessPath = temporaryAccessPathFromEmail(invitationEmail);
  const sentState = temporaryAccountState({
    code: eventCode,
    email: temporaryEmail,
  });
  expect(sentState.invitationFirstSent).toBe(true);
  expect(sentState.invitationJobCount).toBe(1);

  await participantCard.getByRole("button", { name: "Edit schedule" }).click();
  const organizerDrawer = page.getByRole("dialog", {
    name: "Edit Temporary Taylor's schedule",
  });
  await expect(organizerDrawer).toBeVisible();

  return { accessPath, participantCard, organizerDrawer, managedParticipant };
}

module.exports = { checkSentInvitation };
