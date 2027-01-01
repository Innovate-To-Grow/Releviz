const { expect } = require("@playwright/test");

async function finalizeCurrentSelection(page, eventCode) {
  // The attendance is read as soon as the time is picked.
  await expect(
    page.getByText("Attendance review is current for this candidate."),
  ).toBeVisible();
  // The count tiles are backed by a per-person breakdown.
  await expect(
    page
      .locator("#organizer-finalize")
      .getByRole("table", { name: "Attendance by person" }),
  ).toBeVisible();
  // Finalizing reviews the confirmation email before a second, explicit
  // step. The people on these events were added without an invitation, so
  // nobody would be emailed: the review says so and still lets the organizer
  // finalize.
  await page
    .locator("#organizer-finalize")
    .getByRole("button", { name: "Finalize meeting" })
    .click();
  const dialog = page.getByRole("dialog", { name: "Finalize meeting" });
  await expect(dialog.getByText("Step 1 of 2: Review")).toBeVisible();
  await expect(
    dialog.getByText(
      "Nobody has been invited by email, so no confirmation emails will be sent.",
    ),
  ).toBeVisible();
  await expect(dialog.locator('iframe[title="Email preview"]')).toHaveCount(0);
  await dialog.getByRole("button", { name: "Continue", exact: true }).click();
  await expect(
    dialog.getByRole("heading", { name: "Finalize without emailing anyone?" }),
  ).toBeFocused();
  await expect(dialog.getByText("No emails will be sent.")).toBeVisible();
  const finalization = page.waitForResponse(
    (response) =>
      response.request().method() === "PUT" &&
      response.url().includes(`/events/finalization?code=${eventCode}`),
  );
  await dialog
    .getByRole("button", { name: "Finalize meeting", exact: true })
    .click();
  expect((await finalization).status()).toBe(202);
  await expect(dialog).toHaveCount(0);
  await expect(
    page.getByText("The meeting is finalized. Nobody was emailed."),
  ).toBeVisible();
}

module.exports = { finalizeCurrentSelection };
