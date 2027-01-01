const { responseBadge } = require("../workspace/participants");
const { expect } = require("@playwright/test");
const { temporaryAccountState } = require("../database/temporary");
const { emailsSentTo } = require("../helpers/email");

async function openInvitation({ browser, recipient, invitation }) {
  const { accessPath, participantCard } = recipient;
  const { temporaryEmail, eventName, eventCode } = invitation;
  // A link that matches no invitation opens nothing, and says so without
  // hinting at why: an unknown token and, further down, a link whose person
  // has since upgraded look the same.
  const strangerContext = await browser.newContext();
  const strangerPage = await strangerContext.newPage();
  await strangerPage.goto(
    `/temp-access?code=${eventCode}&invitation=${crypto.randomUUID()}`,
  );
  await expect(
    strangerPage.getByRole("heading", {
      name: "This invitation link isn't active",
    }),
  ).toBeVisible();
  await expect(
    strangerPage.getByText(
      "It may have been replaced by a newer invitation, or the organizer changed the address it was sent to.",
    ),
  ).toBeVisible();
  await expect(
    strangerPage.getByRole("heading", { name: eventName }),
  ).toHaveCount(0);
  await strangerContext.close();

  // The emailed link is the credential: opening it lands straight on
  // Taylor's schedule, with no code to type and no second email.
  const temporaryContext = await browser.newContext();
  const temporaryPage = await temporaryContext.newPage();
  // The first attempt to open the link fails on the way. The page keeps the
  // link and offers to try again, and the retry opens the schedule.
  let failNextOpen = true;
  await temporaryPage.route("**/events/temp-access/open", async (route) => {
    if (failNextOpen) {
      failNextOpen = false;
      await route.fulfill({ status: 503, json: {} });
      return;
    }
    await route.continue();
  });
  const openedAt = Date.now();
  await temporaryPage.goto(accessPath);
  await expect(
    temporaryPage.getByText(
      "We could not open your invitation. Check your connection and try again.",
    ),
  ).toBeVisible();
  await expect(temporaryPage.getByLabel("Verification code")).toHaveCount(0);
  await temporaryPage.getByRole("button", { name: "Try again" }).click();
  await expect(
    temporaryPage.getByRole("heading", { name: eventName }),
  ).toBeVisible();
  await expect(
    temporaryPage.getByText("You are responding as Temporary Taylor"),
  ).toBeVisible();
  await expect(temporaryPage.getByLabel("Verification code")).toHaveCount(0);
  await expect(
    temporaryPage.getByRole("heading", { name: "Check your email" }),
  ).toHaveCount(0);
  await expect(temporaryPage).toHaveURL(
    new RegExp(`/temp-access\\?code=${eventCode}$`),
  );
  expect(await emailsSentTo(temporaryEmail, openedAt)).toEqual([]);
  // Opening records that the link was opened. It is not accepting the
  // invitation: that waits for Taylor's own first save or submit.
  const openedState = temporaryAccountState({
    code: eventCode,
    email: temporaryEmail,
  });
  expect(openedState).toEqual(
    expect.objectContaining({
      invitationStatus: "opened",
      invitationOpened: true,
      invitationAccepted: false,
      tempAccessChallengeCount: 0,
      tempSessionCount: 1,
    }),
  );
  // The organizer's row does not move on to Started for an opened link.
  await expect(responseBadge(participantCard)).toHaveText("Invited");

  // Opening the same link again in the same browser lands on the schedule
  // again, still with no code, and keeps the session it has.
  await temporaryPage.goto(accessPath);
  await expect(
    temporaryPage.getByRole("heading", { name: eventName }),
  ).toBeVisible();
  await expect(
    temporaryPage.getByText("You are responding as Temporary Taylor"),
  ).toBeVisible();
  await expect(temporaryPage.getByLabel("Verification code")).toHaveCount(0);
  expect(await emailsSentTo(temporaryEmail, openedAt)).toEqual([]);
  expect(
    temporaryAccountState({ code: eventCode, email: temporaryEmail }),
  ).toEqual(
    expect.objectContaining({
      tempSessionCount: 1,
      activeTempSessionCount: 1,
    }),
  );

  return { temporaryPage, temporaryContext };
}

module.exports = { openInvitation };
