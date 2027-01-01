const { expect } = require("@playwright/test");
const { slotIndex, submitResponse } = require("../calendar/participants");
const { registerAccount, readSession } = require("../helpers/account");
const { recomputeEventResults } = require("../helpers/backend");
const { createEvent, apiJson } = require("../helpers/events");

async function seedWeeklyAvailability({ page, request }) {
  const runId = `${Date.now()}-${Math.round(Math.random() * 100_000)}`;
  const organizerEmail = `calendar-organizer-${runId}@example.com`;
  // A long display name makes the phone-width check below exercise the
  // header's wrapping as well as the calendar's own scroll box.
  await registerAccount(page, organizerEmail, "Calendar", "Organizer Longname");
  const session = await readSession(page);
  const token = session.access;

  const event = await createEvent(request, token, {
    name: `Calendar weekly ${runId}`,
  });
  expect(event.slotCount).toBe(80);
  const mon10 = slotIndex(event, "weekday:1", "10:00");
  const tue11 = slotIndex(event, "weekday:2", "11:00");
  const wed14 = slotIndex(event, "weekday:3", "14:00");
  const thu9 = slotIndex(event, "weekday:4", "09:00");
  const people = [
    {
      name: "Ada",
      inperson: [
        mon10,
        mon10 + 1,
        tue11,
        tue11 + 1,
        wed14,
        wed14 + 1,
        thu9,
        thu9 + 1,
      ],
    },
    {
      name: "Ben",
      inperson: [mon10, mon10 + 1, tue11, tue11 + 1, wed14, wed14 + 1],
    },
    { name: "Cara", inperson: [mon10, mon10 + 1, tue11, tue11 + 1] },
    {
      name: "Dev",
      inperson: [mon10, mon10 + 1, thu9, thu9 + 1],
      weight: 0.5,
    },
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
  const best = results.payload.results.recommendations[0];
  expect(best.label).toBe("Mon 10:00–11:00");
  expect(best.slotIndices).toEqual([mon10, mon10 + 1]);

  return { event, results, best, token };
}

module.exports = { seedWeeklyAvailability };
