const { expect } = require("@playwright/test");
const { temporaryAccountState } = require("../database/temporary");
const { recomputeEventResults } = require("../helpers/backend");
const { openInvitation } = require("./link");
const { apiJson } = require("../helpers/events");
const {
  responseBadge,
  participantSummary,
} = require("../workspace/participants");
const { currentResultsRevision } = require("../workspace/results");

async function submitSharedResponse({
  browser,
  recipient,
  invitation,
  page,
  request,
}) {
  const { participantCard, organizerDrawer, managedParticipant } = recipient;
  const { temporaryEmail, eventCode, organizerSession } = invitation;

  const { temporaryPage, temporaryContext } = await openInvitation({
    browser,
    recipient,
    invitation,
  });

  await expect(participantSummary(page)).toContainText("0 submitted");
  let revisionBeforeResponse = -1;
  await expect
    .poll(
      async () => {
        revisionBeforeResponse = await currentResultsRevision(page);
        return revisionBeforeResponse;
      },
      { timeout: 20_000 },
    )
    .toBeGreaterThan(0);

  // This event keeps the default Available start, so the roster import
  // seeded Taylor's schedule with ones and the brush pre-selects Busy:
  // "Apply to all" paints every slot Busy. The flow only asserts the saved
  // and submitted states and the counted total, never the slot values, so
  // the click still produces the change that drives autosave.
  await temporaryPage.getByRole("button", { name: "Apply to all" }).click();
  await expect(temporaryPage.getByText("Saving draft…")).toBeVisible();
  await expect(
    temporaryPage.getByText("Draft saved. Submit when you are ready."),
  ).toBeVisible();
  await temporaryPage
    .getByRole("button", { name: "Submit availability" })
    .click();
  await expect(temporaryPage.getByText("Schedule submitted.")).toBeVisible();

  // The organizer workspace picks the response up on its own (its live
  // sync checks every 3 s while things change and eases off to every 15 s
  // while nothing does): the roster counts it and the results move on to a
  // newer revision, with no Refresh press.
  await expect(participantSummary(page)).toContainText("1 submitted", {
    timeout: 20_000,
  });
  await expect(responseBadge(participantCard)).toHaveText("Submitted");
  await expect
    .poll(() => currentResultsRevision(page), { timeout: 20_000 })
    .toBeGreaterThan(revisionBeforeResponse);
  await expect(
    page.getByText("New responses load automatically."),
  ).toBeVisible();
  // Live sync cannot be switched off and needs no hand: the header offers
  // neither a rate control nor a Refresh button.
  await expect(page.getByLabel("Check for new responses")).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: "Refresh", exact: true }),
  ).toHaveCount(0);

  await organizerDrawer.getByRole("button", { name: "Save draft" }).click();
  await expect(
    organizerDrawer.getByText(/This response changed after you opened it/),
  ).toBeVisible();
  await organizerDrawer
    .getByRole("button", { name: "Reload latest response" })
    .click();
  await expect(
    organizerDrawer.getByText("Latest response loaded."),
  ).toBeVisible();
  // The drawer's brush also pre-selects Busy for an Available-start event,
  // so choosing Busy is a no-op and the first slot is already Busy after
  // Taylor's "Apply to all". "Submit on behalf" saves regardless of whether
  // anything changed, which is all this flow checks.
  await organizerDrawer
    .getByRole("button", { name: "Busy", exact: true })
    .click();
  await organizerDrawer.locator('[data-cell-idx="0"]').first().click();
  await organizerDrawer
    .getByRole("button", { name: "Submit on behalf" })
    .click();
  await expect(organizerDrawer.getByText("Schedule submitted.")).toBeVisible();

  recomputeEventResults(eventCode);
  const resultsBeforeUpgrade = await apiJson(
    request,
    "GET",
    `/events/results?code=${eventCode}`,
    organizerSession.access,
  );
  expect(resultsBeforeUpgrade.response.status()).toBe(200);
  expect(resultsBeforeUpgrade.payload.results.countedResponseTotal).toBe(1);
  const beforeUpgrade = temporaryAccountState({
    code: eventCode,
    email: temporaryEmail,
  });
  expect(beforeUpgrade).toEqual(
    expect.objectContaining({
      memberId: managedParticipant.memberId,
      participantCount: 1,
      submitted: true,
      accessLevel: "temporary",
      contactVerified: false,
      userEventVisible: true,
      // Taylor's own first save is what accepted the invitation, and no
      // emailed code was ever issued along the way.
      invitationStatus: "submitted",
      invitationAccepted: true,
      tempAccessChallengeCount: 0,
      tempSessionCount: 1,
      activeTempSessionCount: 1,
      revokedTempSessionCount: 0,
      weightMemberId: managedParticipant.memberId,
      weightValue: 0.5,
      weightIncluded: true,
    }),
  );

  return { temporaryPage, beforeUpgrade, temporaryContext };
}

module.exports = { submitSharedResponse };
