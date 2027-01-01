const { expect } = require("@playwright/test");
const { fillTextbox } = require("../helpers/controls");
const { apiJson } = require("../helpers/events");

async function resetSchedule({ page, fixture, request }) {
  const {
    originalName,
    originalCode,
    updatedName,
    organizerSession,
    eventDefinition,
  } = fixture;

  await page.goto("/dashboard");
  const originalCard = page
    .getByRole("link", { name: originalName, exact: true })
    .locator("xpath=ancestor::article");
  await originalCard.getByRole("link", { name: "Edit" }).click();
  await expect(page).toHaveURL(new RegExp(`/edit\\?code=${originalCode}$`));
  await expect(page.getByRole("heading", { name: "Edit event" })).toBeVisible();
  await fillTextbox(page, "Event Name", updatedName);
  await page.getByLabel("End Time").fill("17:30");
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(
    page.getByText("Schedule changes require a response reset"),
  ).toBeVisible();
  const saveButton = page.getByRole("button", { name: "Save changes" });
  await expect(saveButton).toBeDisabled();
  await page
    .getByLabel("I understand that participant availability will be reset.")
    .check();
  await expect(saveButton).toBeEnabled();
  await saveButton.click();
  await expect(page).toHaveURL(new RegExp(`/event\\?code=${originalCode}$`));

  const resetRoster = await apiJson(
    request,
    "GET",
    `/events/roster?code=${originalCode}`,
    organizerSession.access,
  );
  expect(resetRoster.response.status()).toBe(200);
  const resetOrganizer = resetRoster.payload.participants.find(
    (participant) => participant.memberId === organizerSession.user.id,
  );
  expect(resetOrganizer).toBeTruthy();
  expect(resetOrganizer.submitted).toBe(false);
  expect(resetOrganizer.version).toBe(3);
  const resetSchedule = await apiJson(
    request,
    "GET",
    `/events/roster/${resetOrganizer.id}/schedule?code=${originalCode}`,
    organizerSession.access,
  );
  expect(resetSchedule.response.status()).toBe(200);
  expect(resetSchedule.payload.schedule.availabilityInperson).toHaveLength(
    eventDefinition.payload.event.slotCount + 5,
  );
  // A reset re-seeds every slot from the event's starting availability:
  // this event starts Available, so the longer schedule is all ones (it was
  // all zeros when every event started Busy).
  expect(
    resetSchedule.payload.schedule.availabilityInperson.every(
      (value) => value === 1,
    ),
  ).toBe(true);
  expect(
    resetSchedule.payload.schedule.availabilityVirtual.every(
      (value) => value === 1,
    ),
  ).toBe(true);
}

module.exports = { resetSchedule };
