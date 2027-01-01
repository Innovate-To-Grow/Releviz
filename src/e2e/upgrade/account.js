const { expect } = require("@playwright/test");
const { readSession } = require("../helpers/account");
const { latestVerificationCode } = require("../helpers/email");
const { BACKEND_URL } = require("../helpers/environment");
const { apiJson } = require("../helpers/events");

async function upgradeAccount({ temporary, invitation, request }) {
  const { temporaryPage, beforeUpgrade } = temporary;
  const { eventCode, temporaryEmail } = invitation;

  const upgradeStartedAt = Date.now() - 1000;
  const upgradeLink = temporaryPage.getByRole("link", {
    name: "Upgrade to full access",
  });
  await expect(upgradeLink).toHaveAttribute(
    "href",
    `/signup?upgrade=temporary&code=${eventCode}&next=%2Fevent%3Fcode%3D${eventCode}`,
  );
  await upgradeLink.click();
  await expect(temporaryPage).toHaveURL(/\/signup\?.*upgrade=temporary/);
  expect(new URL(temporaryPage.url()).searchParams.has("email")).toBe(false);
  expect(new URL(temporaryPage.url()).searchParams.has("lockedEmail")).toBe(
    false,
  );
  const lockedEmail = temporaryPage.getByLabel("Email");
  await expect(lockedEmail).toHaveValue(temporaryEmail);
  await expect(lockedEmail).toHaveJSProperty("readOnly", true);
  await temporaryPage.getByLabel("First name").fill("Taylor");
  await temporaryPage.getByLabel("Last name").fill("Upgraded");
  await temporaryPage
    .getByLabel("Password", { exact: true })
    .fill("Password123!");
  await temporaryPage.getByLabel("Confirm password").fill("Password123!");
  await temporaryPage
    .getByRole("button", { name: "Send verification code" })
    .click();
  await expect(
    temporaryPage.getByText("Enter the email verification code."),
  ).toBeVisible();
  const upgradeCode = await latestVerificationCode(
    temporaryEmail,
    upgradeStartedAt,
    "register",
  );
  await temporaryPage.getByLabel("Verification code").fill(upgradeCode);
  await temporaryPage
    .getByRole("button", { name: "Verify and continue" })
    .click();
  await expect(temporaryPage).toHaveURL(
    new RegExp(`/event\\?code=${eventCode}$`),
  );
  const fullSession = await readSession(temporaryPage);
  // The upgrade keeps the same member; `afterUpgrade` below asserts the
  // promoted access level straight from the database.
  expect(fullSession.user.id).toBe(beforeUpgrade.memberId);

  const oldTemporarySession = await temporaryPage.evaluate(
    async ({ backendUrl, code }) => {
      const response = await fetch(
        `${backendUrl}/events/temp-access/session?code=${code}`,
        {
          credentials: "include",
        },
      );
      return { status: response.status, payload: await response.json() };
    },
    { backendUrl: BACKEND_URL, code: eventCode },
  );
  expect(oldTemporarySession).toEqual(
    expect.objectContaining({
      status: 403,
      payload: expect.objectContaining({
        errorCode: "temp_account_upgraded",
      }),
    }),
  );
  const clearedTemporarySessionStatus = await temporaryPage.evaluate(
    async ({ backendUrl, code }) => {
      const response = await fetch(
        `${backendUrl}/events/temp-access/session?code=${code}`,
        {
          credentials: "include",
        },
      );
      return response.status;
    },
    { backendUrl: BACKEND_URL, code: eventCode },
  );
  expect(clearedTemporarySessionStatus).toBe(401);

  const fullDashboard = await apiJson(
    request,
    "GET",
    "/dashboard/events",
    fullSession.access,
  );
  expect(fullDashboard.response.status()).toBe(200);
  expect(
    fullDashboard.payload.participating.map((event) => event.code),
  ).toContain(eventCode);
  const fullParticipantView = await apiJson(
    request,
    "GET",
    `/events/participants?code=${eventCode}`,
    fullSession.access,
  );
  expect(fullParticipantView.response.status()).toBe(200);
  expect(fullParticipantView.payload.participants).toHaveLength(1);
  expect(fullParticipantView.payload.participants[0]).toEqual(
    expect.objectContaining({
      id: beforeUpgrade.memberId,
      submitted: 1,
      availabilityInperson: beforeUpgrade.availabilityInperson,
    }),
  );
}

module.exports = { upgradeAccount };
