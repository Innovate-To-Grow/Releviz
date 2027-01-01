const { expect } = require("@playwright/test");
const { ownResponse } = require("./responses");
const { apiJson } = require("../helpers/events");

async function changeAvailabilityDefault({
  page,
  initial,
  request,
  untouchedAccount,
  painterAccount,
}) {
  const { event, organizerToken, allBusy } = initial;
  const { untouchedToken, joinedUntouched } = untouchedAccount;
  const { painterToken, painterBeforeFlip } = painterAccount;

  // The organizer's workspace reports the current setting.
  await page.goto(`/event?code=${event.code}`);
  await expect(
    page.getByRole("heading", { level: 2, name: event.name }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Show all details" }).click();
  const startingDetail = page
    .locator("dl[aria-label='Additional event details'] .detail-list__item")
    .filter({ hasText: "Participants start as" });
  await expect(startingDetail).toContainText("Available");

  // Switching the event to a Busy start is a plain settings change: no
  // response reset is demanded, and the untouched participant is re-seeded
  // while the painted response keeps its values.
  const beforeFlip = await apiJson(
    request,
    "GET",
    `/events?code=${event.code}`,
    organizerToken,
  );
  expect(beforeFlip.response.status()).toBe(200);
  const flipped = await apiJson(
    request,
    "PUT",
    `/events?code=${event.code}`,
    organizerToken,
    {
      name: event.name,
      startingAvailability: "busy",
      expectedVersion: beforeFlip.payload.event.version,
    },
  );
  expect(flipped.response.status()).toBe(200);
  expect(flipped.payload.event.startingAvailability).toBe("busy");
  expect(flipped.payload.event.version).toBe(
    beforeFlip.payload.event.version + 1,
  );

  const untouched = await ownResponse(request, untouchedToken, event.code);
  expect(untouched.availabilityInperson).toEqual(allBusy);
  expect(untouched.availabilityVirtual).toEqual(allBusy);
  expect(untouched.submitted).toBe(0);
  expect(untouched.version).toBeGreaterThan(
    joinedUntouched.payload.participant.version,
  );
  const painterAfterFlip = await ownResponse(request, painterToken, event.code);
  expect(painterAfterFlip.availabilityInperson).toEqual(
    painterBeforeFlip.availabilityInperson,
  );
  expect(painterAfterFlip.availabilityVirtual).toEqual(
    painterBeforeFlip.availabilityVirtual,
  );
  expect(painterAfterFlip.version).toBe(painterBeforeFlip.version);

  return { startingDetail };
}

module.exports = { changeAvailabilityDefault };
