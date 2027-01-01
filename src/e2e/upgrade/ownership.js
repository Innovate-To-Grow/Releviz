const { expect } = require("@playwright/test");
const { temporaryAccountState } = require("../database/temporary");
const { recomputeEventResults } = require("../helpers/backend");
const { apiJson } = require("../helpers/events");
const { expectToast } = require("../workspace/participants");

async function checkUpgradedResponse({
  recipient,
  page,
  request,
  invitation,
  temporary,
}) {
  const { organizerDrawer, managedParticipant } = recipient;
  const { eventCode, organizerSession, temporaryEmail } = invitation;
  const { beforeUpgrade } = temporary;

  // The response was submitted on Taylor's behalf, so saving it as a draft
  // asks first; the save itself is refused because the response is now
  // Taylor's own, which closes the editor.
  await organizerDrawer.getByRole("button", { name: "Save draft" }).click();
  const draftDialog = page.getByRole("dialog", { name: "Save as a draft?" });
  await expect(draftDialog).toContainText(
    "This takes Temporary Taylor's answers out of the results until you submit again.",
  );
  await draftDialog.getByRole("button", { name: "Save as draft" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expectToast(page, /now manages their own response/);
  const fullAccessCard = page.locator(
    `[data-roster-participant-id="${managedParticipant.id}"]`,
  );
  await expect(fullAccessCard.getByText("Answers themselves")).toBeVisible();
  await expect(
    fullAccessCard.getByRole("button", { name: "Edit schedule" }),
  ).toHaveCount(0);

  const organizerRosterAfterUpgrade = await apiJson(
    request,
    "GET",
    `/events/roster?code=${eventCode}`,
    organizerSession.access,
  );
  expect(organizerRosterAfterUpgrade.response.status()).toBe(200);
  expect(organizerRosterAfterUpgrade.payload.participants).toHaveLength(1);
  expect(organizerRosterAfterUpgrade.payload.participants[0]).toEqual(
    expect.objectContaining({
      id: managedParticipant.id,
      memberId: beforeUpgrade.memberId,
      accountAccess: "full",
      canOrganizerEditAvailability: false,
      submitted: true,
      weight: 0.5,
      included: true,
    }),
  );
  recomputeEventResults(eventCode);
  const resultsAfterUpgrade = await apiJson(
    request,
    "GET",
    `/events/results?code=${eventCode}`,
    organizerSession.access,
  );
  expect(resultsAfterUpgrade.response.status()).toBe(200);
  expect(resultsAfterUpgrade.payload.results.countedResponseTotal).toBe(1);

  const afterUpgrade = temporaryAccountState({
    code: eventCode,
    email: temporaryEmail,
  });
  expect(afterUpgrade).toEqual(
    expect.objectContaining({
      memberId: beforeUpgrade.memberId,
      participantPk: beforeUpgrade.participantPk,
      participantCount: 1,
      submitted: true,
      accessLevel: "full",
      contactVerified: true,
      hasUsablePassword: true,
      invitationMemberId: beforeUpgrade.memberId,
      weightPk: beforeUpgrade.weightPk,
      weightMemberId: beforeUpgrade.memberId,
      weightValue: 0.5,
      weightIncluded: true,
      userEventVisible: true,
      tempSessionCount: 1,
      activeTempSessionCount: 0,
      revokedTempSessionCount: 1,
    }),
  );
  expect(afterUpgrade.participantName).toBe("Taylor Upgraded");
  expect(afterUpgrade.availabilityInperson).toEqual(
    beforeUpgrade.availabilityInperson,
  );
}

module.exports = { checkUpgradedResponse };
