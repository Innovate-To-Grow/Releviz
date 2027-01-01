const { test, expect } = require("@playwright/test");
const { paintConflicts } = require("./conflicts");
const { changeAvailabilityDefault } = require("./defaults");
const { joinWithoutEditing, verifyBusyEditor } = require("./untouched");
const { registerAccount, readSession } = require("../helpers/account");
const { createEvent } = require("../helpers/events");

async function createDefaultEvent({ page, request }) {
  // Three accounts register through the passwordless flow.
  test.setTimeout(180_000);

  const runId = `${Date.now()}-${Math.round(Math.random() * 100_000)}`;
  await registerAccount(
    page,
    `start-organizer-${runId}@example.com`,
    "Sam",
    "Starter",
  );
  const organizerToken = (await readSession(page)).access;
  const event = await createEvent(request, organizerToken, {
    name: `Starting availability ${runId}`,
    accessMode: "open_link",
  });
  // Left unset by the helper, so the API applied the product default.
  expect(event.startingAvailability).toBe("available");
  expect(event.slotCount).toBe(80);
  const allAvailable = Array(event.slotCount).fill(1);
  const allBusy = Array(event.slotCount).fill(0);

  return { runId, event, allAvailable, organizerToken, allBusy };
}

async function exerciseStartingAvailability({ browser, page, request }) {
  const initial = await createDefaultEvent({ page, request });
  const painterAccount = await paintConflicts({ browser, initial, request });
  const untouchedAccount = await joinWithoutEditing({
    browser,
    initial,
    request,
  });
  const changed = await changeAvailabilityDefault({
    page,
    initial,
    request,
    untouchedAccount,
    painterAccount,
  });
  await verifyBusyEditor({
    untouchedAccount,
    initial,
    page,
    changed,
    painterAccount,
  });
}

// The starting schedule: every slot begins Available so people paint Busy
// over the times that do not work, the editor pre-selects the opposite brush,
// and the organizer's "Participants start as" setting re-seeds anyone who has
// not touched their schedule yet. The event is created through the API with
// the product default; the browser drives the participant editor.

test.describe("Starting availability", () => {
  test(
    "participants start Available, paint Busy over conflicts, and follow the organizer's setting",
    exerciseStartingAvailability,
  );
});
