const { expect } = require("@playwright/test");
const { temporaryAccountState } = require("../database/temporary");
const { dispatchEmailJobs } = require("../helpers/backend");
const { apiJson } = require("../helpers/events");
const { reviewEmail, continueToConfirm } = require("../workspace/email");
const {
  responseBadge,
  openAddPanel,
  expectToast,
  LIVE_SYNC_TIMEOUT_MS,
} = require("../workspace/participants");

async function inviteAnotherParticipant({
  accessPath,
  invitation,
  page,
  request,
  delivery,
  temporary,
}) {
  const { runId, eventName, eventCode, organizerSession } = invitation;
  const { eventDeliveryProgress } = delivery;
  const { temporaryContext } = temporary;

  // Taylor answers with the account now, so the old private link opens
  // nothing, and says no more than any other link that matches nothing.
  const oldLinkPage = await temporaryContext.newPage();
  await oldLinkPage.goto(accessPath);
  await expect(
    oldLinkPage.getByRole("heading", {
      name: "This invitation link isn't active",
    }),
  ).toBeVisible();
  await expect(
    oldLinkPage.getByRole("heading", { name: eventName }),
  ).toHaveCount(0);
  await oldLinkPage.close();

  // Add and send invitation adds the person without emailing them and
  // opens the invitation review above the panel. Closing the review
  // leaves them added and uninvited, with Send invitation on the result.
  const addedEmail = `added-${runId}@example.com`;
  const addPanel = await openAddPanel(page);
  await addPanel
    .getByRole("textbox", { name: "Full name" })
    .fill("Added Avery");
  await addPanel.getByRole("textbox", { name: "Email" }).fill(addedEmail);
  await addPanel
    .getByRole("button", { name: "Add and send invitation" })
    .click();
  const addInviteDialog = page.getByRole("dialog", {
    name: "Send invitations",
  });
  await reviewEmail(addInviteDialog, {
    summary: ["1 will get an invitation now"],
    to: `Added Avery <${addedEmail}>`,
    subject: `Share your availability for ${eventName}`,
    heading: "You're invited",
  });
  await addInviteDialog.getByRole("button", { name: "Cancel" }).click();
  await expect(addInviteDialog).toHaveCount(0);
  await expect(
    addPanel.getByText("Added Avery was added. No invitation was sent."),
  ).toBeVisible();
  await expect(
    addPanel.getByRole("button", { name: "Send invitation", exact: true }),
  ).toBeVisible();
  await addPanel.getByRole("button", { name: "Done" }).click();
  await expect(addPanel).toHaveCount(0);
  // Adding someone never selects them, so a later Send invitation cannot
  // quietly include a person who was added without one.
  await expect(
    page.getByRole("region", { name: "Selected people" }),
  ).toHaveCount(0);
  // The list keeps saying that person has not been emailed, for as long
  // as that is true.
  const notInvitedBanner = page
    .getByRole("status")
    .filter({ hasText: /been invited yet/ });
  await expect(notInvitedBanner).toContainText(
    "1 person hasn't been invited yet. Nobody is emailed until you send invitations.",
  );

  const rosterAfterAdd = await apiJson(
    request,
    "GET",
    `/events/roster?code=${eventCode}`,
    organizerSession.access,
  );
  expect(rosterAfterAdd.response.status()).toBe(200);
  const addedParticipant = rosterAfterAdd.payload.participants.find(
    (participant) => participant.email === addedEmail,
  );
  expect(addedParticipant).toEqual(
    expect.objectContaining({ invitationStatus: "not_sent" }),
  );
  const addedCard = page.locator(
    `[data-roster-participant-id="${addedParticipant.id}"]`,
  );
  await expect(responseBadge(addedCard)).toHaveText("Not invited");
  const addedState = temporaryAccountState({
    code: eventCode,
    email: addedEmail,
  });
  expect(addedState).toEqual(
    expect.objectContaining({
      invitationJobCount: 0,
      invitationFirstSent: false,
    }),
  );

  // Selecting the row brings up the selection bar; sending reviews who
  // gets an email, and the email itself, before a second confirmation.
  await addedCard.getByLabel("Select Added Avery").check();
  const selectionBar = page.getByRole("region", { name: "Selected people" });
  await expect(selectionBar).toContainText("1 selected");
  await selectionBar.getByRole("button", { name: "Send invitation…" }).click();
  const sendDialog = page.getByRole("dialog", { name: "Send invitations" });
  await reviewEmail(sendDialog, {
    summary: ["1 will get an invitation now"],
    to: `Added Avery <${addedEmail}>`,
    subject: `Share your availability for ${eventName}`,
    heading: "You're invited",
  });
  const sendAveryInvitation = await continueToConfirm(
    sendDialog,
    "Send 1 invitation now?",
    "Send 1 invitation",
  );
  await sendAveryInvitation.click();
  await expect(sendDialog).toHaveCount(0);
  await expectToast(page, "Queued 1 invitation.");
  await expect(selectionBar).toHaveCount(0);
  await expect(eventDeliveryProgress).toBeVisible();
  await expect(notInvitedBanner).toHaveCount(0);

  dispatchEmailJobs();
  // Delivery moves the invitation, which the live sync picks up as a
  // roster change.
  await expect(responseBadge(addedCard)).toHaveText("Invited", {
    timeout: LIVE_SYNC_TIMEOUT_MS,
  });
  const rosterAfterSend = await apiJson(
    request,
    "GET",
    `/events/roster?code=${eventCode}`,
    organizerSession.access,
  );
  expect(rosterAfterSend.response.status()).toBe(200);
  expect(
    rosterAfterSend.payload.participants.find(
      (participant) => participant.id === addedParticipant.id,
    )?.invitationStatus,
  ).toBe("sent");
  const sentAddedState = temporaryAccountState({
    code: eventCode,
    email: addedEmail,
  });
  expect(sentAddedState).toEqual(
    expect.objectContaining({
      invitationJobCount: 1,
      invitationFirstSent: true,
    }),
  );

  await temporaryContext.close();
}

module.exports = { inviteAnotherParticipant };
