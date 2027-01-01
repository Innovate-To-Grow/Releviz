const { expect } = require("@playwright/test");
const { slotIndex, submitResponse } = require("../calendar/participants");
const { registerAccount, readSession } = require("../helpers/account");
const { recomputeEventResults } = require("../helpers/backend");
const { createEvent, apiJson } = require("../helpers/events");

async function seedBlockedTimes({ page, request }) {
  const runId = `${Date.now()}-${Math.round(Math.random() * 100_000)}`;
  await registerAccount(
    page,
    `calendar-blocked-${runId}@example.com`,
    "Blocked",
    "Organizer",
  );
  const token = (await readSession(page)).access;

  // Blocks are stored per group as row positions, so Monday 10:00–11:00 is
  // rows 2 and 3 of "weekday:1". Blocking flags slots without renumbering
  // them: the index space and slotCount are the same as an open event's.
  const event = await createEvent(request, token, {
    name: `Calendar blocked ${runId}`,
    blockedSlots: { "weekday:1": [2, 3] },
  });
  expect(event.blockedSlots).toEqual({ "weekday:1": [2, 3] });
  expect(event.slotGroups[0].slots[2].blocked).toBe(true);
  expect(event.slotGroups[0].slots[1].blocked).toBe(false);
  expect(event.slotCount).toBe(80);
  const mon10 = slotIndex(event, "weekday:1", "10:00");
  const tue9 = slotIndex(event, "weekday:2", "09:00");
  const tue11 = slotIndex(event, "weekday:2", "11:00");

  // Everyone is free inside the blocked window, so if blocks leaked into
  // the ranking Monday would win; only two of three are free on Tuesday.
  const people = [
    { name: "Eve", inperson: [mon10, mon10 + 1, tue11, tue11 + 1] },
    { name: "Finn", inperson: [mon10, mon10 + 1, tue11, tue11 + 1] },
    { name: "Gus", inperson: [mon10, mon10 + 1] },
  ];
  for (const person of people) {
    await submitResponse(request, token, event, {
      ...person,
      email: `${person.name.toLowerCase()}-${runId}@example.com`,
    });
  }
  recomputeEventResults(event.code);
  const results = await apiJson(
    request,
    "GET",
    `/events/results?code=${event.code}`,
    token,
  );
  expect(results.response.status()).toBe(200);
  const snapshot = results.payload.results;
  expect(snapshot.blockedSlotIndices).toEqual([mon10, mon10 + 1]);
  for (const recommendation of snapshot.recommendations) {
    expect(recommendation.slotIndices).not.toContain(mon10);
    expect(recommendation.slotIndices).not.toContain(mon10 + 1);
  }
  expect(snapshot.recommendations[0].label).toBe("Tue 11:00–12:00");
  expect(snapshot.channels.inperson.weighted[mon10]).toBe(0);

  return { event, mon10, tue9, token, runId };
}

module.exports = { seedBlockedTimes };
