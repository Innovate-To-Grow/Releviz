const { expect } = require("@playwright/test");
const { isoDate } = require("./grid");
const { selectVirtualWindow } = require("./hybrid-selection");
const { slotIndex, submitResponse } = require("./participants");
const { registerAccount, readSession } = require("../helpers/account");
const { recomputeEventResults } = require("../helpers/backend");
const { DAY_MS } = require("../helpers/environment");
const { createEvent } = require("../helpers/events");

async function seedHybridEvent({ page, request }) {
  const runId = `${Date.now()}-${Math.round(Math.random() * 100_000)}`;
  await registerAccount(
    page,
    `calendar-hybrid-${runId}@example.com`,
    "Hy",
    "Brid",
  );
  const token = (await readSession(page)).access;
  const dates = Array.from({ length: 9 }, (_, offset) =>
    isoDate(Date.now() + (7 + offset) * DAY_MS),
  );
  const event = await createEvent(request, token, {
    name: `Calendar hybrid ${runId}`,
    mode: "mixed",
    location: "Studio B / video call",
    daySelectionType: "specific_dates",
    specificDates: dates,
    startTime: "09:00",
    endTime: "12:00",
  });
  expect(event.slotGroups).toHaveLength(9);
  expect(event.slotCount).toBe(54);
  const day = (offset, localStart) =>
    slotIndex(event, `date:${dates[offset]}`, localStart);
  const people = [
    {
      name: "Ines",
      inperson: [day(0, "09:00"), day(0, "09:30")],
      virtual: [day(8, "10:00"), day(8, "10:30")],
    },
    {
      name: "Jon",
      inperson: [day(0, "09:00"), day(0, "09:30")],
      virtual: [day(8, "10:00"), day(8, "10:30")],
    },
    {
      name: "Kim",
      inperson: [day(0, "09:00"), day(0, "09:30")],
      virtual: [day(7, "09:00"), day(7, "09:30")],
    },
  ];
  for (const person of people) {
    await submitResponse(request, token, event, {
      ...person,
      email: `${person.name.toLowerCase()}-${runId}@example.com`,
    });
  }
  recomputeEventResults(event.code);

  return { event, dates, token };
}

async function exerciseHybridCalendar({ page, request }) {
  const fixture = await seedHybridEvent({ page, request });
  await selectVirtualWindow({ page, fixture, request });
}

module.exports = { exerciseHybridCalendar };
