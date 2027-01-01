const { expect } = require("@playwright/test");
const { apiJson } = require("../../helpers/events");
const { readParticipant } = require("./participant");

async function checkAutosaveRecovery({
  attendee,
  navigation,
  response,
  request,
  fixture,
}) {
  const { participantPage } = attendee;
  const { updateRoutePattern } = navigation;
  const {
    cell,
    keyboardSlotIndex,
    beforeUnloadIsBlocked,
    savedStatus,
    participantSession,
    serverSlotIndex,
    conflictLocalSlotIndex,
  } = response;
  const { eventCode } = fixture;

  // Reset the grid so the following keyboard action makes a real change.
  // The previous navigation check deliberately left every slot Available,
  // which is also the editor's default paint value.
  const resetToBusyResponse = participantPage.waitForResponse(
    (response) =>
      response.request().method() === "PUT" &&
      updateRoutePattern.test(response.url()) &&
      response.ok(),
  );
  await participantPage.getByRole("button", { name: "Mark all Busy" }).click();
  await resetToBusyResponse;
  await expect(cell(keyboardSlotIndex)).toHaveAttribute(
    "aria-selected",
    "false",
  );

  let failNextAutosave = true;
  const failAutosaveOnce = async (route) => {
    if (failNextAutosave && route.request().method() === "PUT") {
      failNextAutosave = false;
      await route.fulfill({
        status: 503,
        contentType: "application/json",
        body: JSON.stringify({ error: "Temporary autosave outage" }),
      });
      return;
    }
    await route.continue();
  };
  await participantPage.route(updateRoutePattern, failAutosaveOnce);
  const failedAutosaveResponse = participantPage.waitForResponse(
    (response) =>
      response.request().method() === "PUT" &&
      updateRoutePattern.test(response.url()) &&
      response.status() === 503,
  );
  await cell(keyboardSlotIndex).focus();
  await participantPage.keyboard.press("Enter");
  await failedAutosaveResponse;
  await expect(
    participantPage.getByText("Temporary autosave outage"),
  ).toBeVisible();
  expect(await beforeUnloadIsBlocked()).toBe(true);
  const retriedAutosaveResponse = participantPage.waitForResponse(
    (response) =>
      response.request().method() === "PUT" &&
      updateRoutePattern.test(response.url()) &&
      response.ok(),
  );
  await participantPage.getByRole("button", { name: "Retry save" }).click();
  await retriedAutosaveResponse;
  await expect(savedStatus).toBeVisible();
  expect(await beforeUnloadIsBlocked()).toBe(false);
  await participantPage.unroute(updateRoutePattern, failAutosaveOnce);

  const currentParticipant = await readParticipant(
    request,
    eventCode,
    participantSession,
  );
  expect(currentParticipant.availabilityInperson[keyboardSlotIndex]).toBe(1);

  const concurrentSchedule = [...currentParticipant.availabilityInperson];
  concurrentSchedule[serverSlotIndex] = 1;
  const concurrentUpdate = await apiJson(
    request,
    "PUT",
    `/events/participants/update?code=${eventCode}&participantId=${participantSession.user.id}`,
    participantSession.access,
    {
      availabilityInperson: concurrentSchedule,
      submitted: 0,
      expectedVersion: currentParticipant.version,
    },
  );
  expect(concurrentUpdate.response.status()).toBe(200);

  await cell(conflictLocalSlotIndex).focus();
  await participantPage.keyboard.press("Enter");
  await expect(
    participantPage.getByText(/changed in another session/i),
  ).toBeVisible();
  expect(await beforeUnloadIsBlocked()).toBe(true);
  await participantPage
    .getByRole("button", { name: "Reload latest response" })
    .click();
  await expect(savedStatus).toBeVisible();
  await expect(cell(serverSlotIndex)).toHaveAttribute("aria-selected", "true");
  await expect(cell(conflictLocalSlotIndex)).toHaveAttribute(
    "aria-selected",
    "false",
  );
  expect(await beforeUnloadIsBlocked()).toBe(false);

  return { concurrentUpdate };
}

module.exports = { checkAutosaveRecovery };
