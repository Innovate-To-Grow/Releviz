const { expect } = require("@playwright/test");
const { assertManagedEventState } = require("../database/events");
const { apiJson } = require("../helpers/events");

async function manageCopy({ page, fixture, request }) {
  const { updatedName, organizerSession, originalCode } = fixture;

  await page.goto("/dashboard");
  const updatedCard = page
    .getByRole("link", { name: updatedName, exact: true })
    .locator("xpath=ancestor::article");
  await updatedCard.getByRole("button", { name: "Duplicate" }).click();
  await expect(
    page.getByText(`${updatedName} was duplicated as a new active event.`),
  ).toBeVisible();
  const copyName = `${updatedName} (copy)`;
  const copyCard = page
    .getByRole("link", { name: copyName, exact: true })
    .locator("xpath=ancestor::article");
  await expect(copyCard.getByText("Status: active")).toBeVisible();
  const copyCodeText = await copyCard.getByText(/^Code: /).textContent();
  const copyCode = copyCodeText.replace("Code: ", "").trim();
  const copyRoster = await apiJson(
    request,
    "GET",
    `/events/roster?code=${copyCode}`,
    organizerSession.access,
  );
  expect(copyRoster.response.status()).toBe(200);
  expect(copyRoster.payload.participants).toEqual([]);

  // Archiving says what it does first, and can be backed out of.
  await updatedCard.getByRole("button", { name: "Archive" }).click();
  const archiveDialog = page.getByRole("dialog", {
    name: "Archive this event?",
  });
  await expect(archiveDialog).toContainText("People can no longer respond.");
  await archiveDialog.getByRole("button", { name: "Cancel" }).click();
  await expect(archiveDialog).toHaveCount(0);
  await expect(updatedCard.getByText("Status: active")).toBeVisible();
  await updatedCard.getByRole("button", { name: "Archive" }).click();
  await archiveDialog.getByRole("button", { name: "Archive event" }).click();
  await expect(page.getByText(`${updatedName} was archived.`)).toBeVisible();
  await expect(updatedCard.getByText("Status: archived")).toBeVisible();
  await expect(updatedCard.getByRole("link", { name: "Edit" })).toHaveAttribute(
    "aria-disabled",
    "true",
  );
  // Archiving moves the card out of the active list into its own section:
  // the copy is the only active event left.
  await expect(
    page.getByRole("heading", { name: "My Events (1)", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Archived (1)", exact: true }),
  ).toBeVisible();
  await expect(
    page
      .getByRole("region", { name: /Archived \(1\)/ })
      .getByRole("link", { name: updatedName, exact: true }),
  ).toBeVisible();

  await copyCard.getByRole("button", { name: "Delete" }).click();
  const deleteButton = page.getByRole("button", {
    name: "Delete event permanently",
  });
  await expect(deleteButton).toBeDisabled();
  // A wrong code explains itself inline rather than only leaving the
  // button disabled.
  const confirmationInput = page.getByLabel("Event code confirmation");
  const confirmationError = page.getByText(
    "Type the event code exactly to confirm deletion",
  );
  await confirmationInput.fill("WRONG");
  await expect(confirmationError).toBeVisible();
  await expect(confirmationInput).toHaveAttribute("aria-invalid", "true");
  await expect(deleteButton).toBeDisabled();
  await confirmationInput.fill(copyCode);
  await expect(confirmationError).toBeHidden();
  await expect(deleteButton).toBeEnabled();
  await deleteButton.click();
  await expect(
    page.getByText(`${copyName} was permanently deleted.`),
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: copyName, exact: true }),
  ).toHaveCount(0);

  const deletedCopy = await apiJson(
    request,
    "GET",
    `/events?code=${copyCode}`,
    organizerSession.access,
  );
  expect(deletedCopy.response.status()).toBe(404);
  assertManagedEventState({
    original_code: originalCode,
    deleted_copy_code: copyCode,
    organizer_id: organizerSession.user.id,
    updated_name: updatedName,
  });
}

module.exports = { manageCopy };
