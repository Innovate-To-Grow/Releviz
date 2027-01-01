const { expect } = require("@playwright/test");
const { latestVerificationCode } = require("./email");
const { BACKEND_URL } = require("./environment");

// Both /login and /signup render the same passwordless panel: request a code
// for an email address, then confirm it. Existing accounts sign in and unknown
// addresses are created, so this drives registration and login alike.
async function continueWithEmail(page, email, startedAt, purpose) {
  await page.getByLabel("Email").fill(email);
  const codeStep = page.getByRole("heading", { name: "Verify Your Identity" });
  // Firefox on CI has dropped the first submit right after hydration. Asking
  // again only issues another code, and the newest one is the one read.
  for (let attempt = 1; attempt <= 3; attempt += 1) {
    await page
      .getByRole("button", { name: "Continue", exact: true })
      .click({ timeout: 5_000 })
      .catch(() => {});
    const sent = await codeStep
      .waitFor({ state: "visible", timeout: 5_000 })
      .then(
        () => true,
        () => false,
      );
    if (sent) break;
  }
  await expect(codeStep).toBeVisible();
  const code = await latestVerificationCode(email, startedAt, purpose);
  await page.getByLabel("Verification code").fill(code);
  await page.getByRole("button", { name: "Continue", exact: true }).click();
}

async function expectDashboard(page) {
  await expect(page).toHaveURL(/\/dashboard$/);
  await expect(
    page.getByRole("heading", { name: "My Dashboard" }),
  ).toBeVisible();
}

async function registerAccount(page, email, firstName, lastName) {
  const startedAt = Date.now() - 1000;
  await page.goto("/signup");
  await continueWithEmail(page, email, startedAt, "register");

  // A brand-new account carries no name yet, so verification lands on the
  // profile-completion step before the dashboard.
  await expect(page).toHaveURL(/complete_profile=1/);
  await page.getByRole("textbox", { name: "First name" }).fill(firstName);
  await page.getByRole("textbox", { name: "Last name" }).fill(lastName);
  await page.getByRole("button", { name: "Continue" }).click();
  await expectDashboard(page);

  const storedCredentials = await page.evaluate(() => ({
    local: window.localStorage.getItem("releviz.auth"),
    session: window.sessionStorage.getItem("releviz.auth"),
    visibleCookies: document.cookie,
  }));
  expect(storedCredentials.local).toBeNull();
  expect(storedCredentials.session).toBeNull();
  expect(storedCredentials.visibleCookies).not.toContain("releviz_refresh");
  await page.reload();
  await expect(
    page.getByRole("heading", { name: "My Dashboard" }),
  ).toBeVisible();
}

async function loginWithEmailCode(page, email) {
  const startedAt = Date.now() - 1000;
  await page.goto("/login");
  await continueWithEmail(page, email, startedAt, "login");
  await expectDashboard(page);
}

async function readSession(page) {
  const payload = await page.evaluate(async (backendUrl) => {
    const response = await fetch(`${backendUrl}/authn/refresh/`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: "{}",
      credentials: "include",
    });
    if (!response.ok)
      throw new Error(`Unable to refresh test session: ${response.status}`);
    return response.json();
  }, BACKEND_URL);
  // The session payload identifies the member as `member_uuid`. Alias it to
  // `id` so callers can use one stable name for the member identifier.
  return {
    ...payload,
    user: { ...payload.user, id: payload.user.member_uuid },
  };
}

module.exports = {
  continueWithEmail,
  expectDashboard,
  loginWithEmailCode,
  readSession,
  registerAccount,
};
