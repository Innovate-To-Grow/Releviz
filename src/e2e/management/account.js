const { expect } = require("@playwright/test");
const { assertDeletedAccountState } = require("../database/accounts");
const {
  registerAccount,
  readSession,
  loginWithEmailCode,
  expectDashboard,
} = require("../helpers/account");
const { latestVerificationCode } = require("../helpers/email");
const { BACKEND_URL } = require("../helpers/environment");
const { apiJson } = require("../helpers/events");

async function exerciseAccountLifecycle({ browser, page, request }) {
  const runId = `${Date.now()}-${Math.round(Math.random() * 100_000)}`;
  const email = `account-${runId}@example.com`;
  const resetPassword = "ResetPassword123!";
  const finalPassword = "FinalPassword123!";

  await registerAccount(page, email, "Alex", "Account");
  const memberSession = await readSession(page);
  const memberId = memberSession.user.id;

  const otherContext = await browser.newContext();
  const otherPage = await otherContext.newPage();
  await loginWithEmailCode(otherPage, email);
  const otherOriginalSession = await readSession(otherPage);

  const resetStartedAt = Date.now() - 1000;
  await page.goto("/recover");
  await page.getByLabel("Email").fill(email);
  await page.getByRole("button", { name: "Send reset code" }).click();
  await expect(
    page.getByText(
      "If an account exists for that email, a reset code has been sent. Check your inbox.",
    ),
  ).toBeVisible();
  const resetCode = await latestVerificationCode(
    email,
    resetStartedAt,
    "password_reset",
  );
  await page.getByLabel("Reset code").fill(resetCode);
  await page.getByLabel("New password", { exact: true }).fill(resetPassword);
  await page.getByLabel("Confirm new password").fill(resetPassword);
  await page.getByRole("button", { name: "Reset password" }).click();
  await expect(page).toHaveURL(/\/login\?status=password-reset$/);
  await expect(
    page.getByText("Password reset complete. Continue with your email."),
  ).toBeVisible();

  for (const access of [memberSession.access, otherOriginalSession.access]) {
    const revoked = await apiJson(request, "GET", "/authn/profile/", access);
    expect(revoked.response.status()).toBe(401);
  }

  // Password mode proves the password set through /recover works in the UI.
  await page
    .getByRole("button", { name: "Sign in with password instead" })
    .click();
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(resetPassword);
  await page.getByRole("button", { name: "Sign In", exact: true }).click();
  await expectDashboard(page);
  const resetSession = await readSession(page);
  await page.goto("/settings");
  // The change-password fields sit inside a collapsed disclosure.
  const passwordForm = page.locator("form#password");
  await passwordForm.locator("summary").click();
  await passwordForm.getByLabel("Current password").fill(resetPassword);
  await passwordForm
    .getByLabel("New password", { exact: true })
    .fill(finalPassword);
  await passwordForm.getByLabel("Confirm new password").fill(finalPassword);
  await passwordForm.getByRole("button", { name: "Change password" }).click();
  await expect(page).toHaveURL(/\/login\?status=password-changed$/);
  await expect(
    page.getByText(
      "Password changed. Continue with your email on this device.",
    ),
  ).toBeVisible();
  const changedSessionRejected = await apiJson(
    request,
    "GET",
    "/authn/profile/",
    resetSession.access,
  );
  expect(changedSessionRejected.response.status()).toBe(401);

  const oldPasswordLogin = await request.post(`${BACKEND_URL}/authn/login/`, {
    data: { email, password: resetPassword },
  });
  expect(oldPasswordLogin.status()).toBe(400);

  await loginWithEmailCode(page, email);
  const primaryFinalSession = await readSession(page);
  await loginWithEmailCode(otherPage, email);
  const otherFinalSession = await readSession(otherPage);

  // Revoking one device from another only reaches that device on its next
  // client-side route change: its cached access token still looks usable
  // until the workspace asks the API again.
  await page.goto("/settings");
  const otherDevice = page
    .getByRole("listitem")
    .filter({ hasText: "Other device" });
  await expect(otherDevice).toHaveCount(1);
  await otherDevice.getByRole("button", { name: "Revoke" }).click();
  await expect(otherDevice).toHaveCount(0);
  const revokedOtherSession = await apiJson(
    request,
    "GET",
    "/authn/profile/",
    otherFinalSession.access,
  );
  expect(revokedOtherSession.response.status()).toBe(401);
  await otherPage.getByRole("link", { name: "Create New Event" }).click();
  await expect(otherPage).toHaveURL(/\/login\?next=%2Fcreate/);

  await page.goto("/settings");
  await page.getByRole("button", { name: "Sign out all devices" }).click();
  await expect(page).toHaveURL(/\/login\?status=signed-out-all$/);
  await expect(
    page.getByText("All devices have been signed out."),
  ).toBeVisible();

  for (const access of [primaryFinalSession.access, otherFinalSession.access]) {
    const revoked = await apiJson(request, "GET", "/authn/profile/", access);
    expect(revoked.response.status()).toBe(401);
  }

  await loginWithEmailCode(page, email);
  await page.goto("/settings");
  // The delete fields also sit inside a collapsed disclosure.
  const deleteForm = page.locator("form#danger-zone");
  await deleteForm.locator("summary").click();
  await deleteForm.getByLabel("Type DELETE to confirm").fill("DELETE");
  // Deletion is confirmed by an emailed code, not by the password.
  const deleteStartedAt = Date.now() - 1000;
  await deleteForm
    .getByRole("button", { name: "Email a confirmation code" })
    .click();
  await expect(
    page.getByText(
      "We emailed a confirmation code. Enter it to delete your account.",
    ),
  ).toBeVisible();
  const deleteCode = await latestVerificationCode(
    email,
    deleteStartedAt,
    "account_delete",
  );
  await deleteForm.getByLabel("Confirmation code").fill(deleteCode);
  await deleteForm
    .getByRole("button", { name: "Delete account permanently" })
    .click();
  await expect(page).toHaveURL(/\/login\?status=account-deleted$/);
  await expect(page.getByText("Your account has been deleted.")).toBeVisible();

  const deletedLogin = await request.post(`${BACKEND_URL}/authn/login/`, {
    data: { email, password: finalPassword },
  });
  expect(deletedLogin.status()).toBe(400);
  assertDeletedAccountState({ member_id: memberId, email });
  await otherContext.close();
}

module.exports = { exerciseAccountLifecycle };
