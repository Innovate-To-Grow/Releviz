const { expect } = require("@playwright/test");
const { registerAccount, readSession } = require("../helpers/account");
const { fillTextbox, selectOption } = require("../helpers/controls");
const { apiJson } = require("../helpers/events");
const { importRoster } = require("../workspace/participants");

async function prepareSubmittedEvent({ page, request }) {
  const runId = `${Date.now()}-${Math.round(Math.random() * 100_000)}`;
  const email = `manager-${runId}@example.com`;
  const originalName = `Lifecycle ${runId}`;
  const updatedName = `${originalName} Updated`;

  await registerAccount(page, email, "Morgan", "Manager");
  await page.getByRole("link", { name: "Create New Event" }).click();
  await fillTextbox(page, "Event Name", originalName);
  await fillTextbox(page, "Location / Address", "Lifecycle Room");
  await selectOption(page, "Event timezone", "UTC");
  await page.getByRole("button", { name: "Create Event" }).click();
  await page.waitForURL(/\/event\?code=/);
  await expect(
    page.getByText("This event is active and accepting responses."),
  ).toBeVisible();
  const originalCode = new URL(page.url()).searchParams.get("code");
  const organizerSession = await readSession(page);

  const eventDefinition = await apiJson(
    request,
    "GET",
    `/events?code=${originalCode}`,
    organizerSession.access,
  );
  expect(eventDefinition.response.status()).toBe(200);
  // Created with the form's defaults, so participants start Available; the
  // response reset below re-seeds schedules from this setting.
  expect(eventDefinition.payload.event.startingAvailability).toBe("available");

  const launchSeedEmail = `lifecycle-seed-${runId}@example.com`;
  const launchSeed = await importRoster(
    request,
    originalCode,
    organizerSession.access,
    `name,email,group\nLifecycle Seed,${launchSeedEmail},Lifecycle`,
  );
  expect(launchSeed.receipt).toEqual(
    expect.objectContaining({
      importedCount: 1,
      createdCount: 1,
      updatedCount: 0,
    }),
  );
  const removedLaunchEndpoint = await apiJson(
    request,
    "POST",
    `/events/launch?code=${originalCode}`,
    organizerSession.access,
    {
      expectedVersion: eventDefinition.payload.event.version,
      idempotencyKey: crypto.randomUUID(),
      selection: { allEligible: true },
    },
  );
  expect(removedLaunchEndpoint.response.status()).toBe(404);

  const joined = await apiJson(
    request,
    "POST",
    `/events/participants?code=${originalCode}`,
    organizerSession.access,
    {},
  );
  expect(joined.response.status()).toBe(201);
  const schedule = Array(eventDefinition.payload.event.slotCount).fill(1);
  const submitted = await apiJson(
    request,
    "PUT",
    `/events/participants/update?code=${originalCode}&participantId=${organizerSession.user.id}`,
    organizerSession.access,
    {
      availabilityInperson: schedule,
      availabilityVirtual: schedule,
      submitted: 1,
      expectedVersion: joined.payload.participant.version,
    },
  );
  expect(submitted.response.status()).toBe(200);

  return {
    originalName,
    originalCode,
    updatedName,
    organizerSession,
    eventDefinition,
  };
}

module.exports = { prepareSubmittedEvent };
