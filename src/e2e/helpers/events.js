const { expect } = require("@playwright/test");
const { BACKEND_URL, DAY_MS } = require("./environment");

function datetimeLocalHoursFromNow(hours) {
  const value = new Date(Date.now() + hours * 60 * 60 * 1000);
  value.setMinutes(value.getMinutes() - value.getTimezoneOffset());
  return value.toISOString().slice(0, 16);
}

function nextWeekdayDate() {
  const value = new Date();
  value.setUTCHours(0, 0, 0, 0);
  do {
    value.setUTCDate(value.getUTCDate() + 1);
  } while (value.getUTCDay() === 0 || value.getUTCDay() === 6);
  return value.toISOString().slice(0, 10);
}

async function apiJson(request, method, url, token, body) {
  const response = await request.fetch(`${BACKEND_URL}${url}`, {
    method,
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    data: body,
  });
  const text = await response.text();
  let payload = null;
  try {
    payload = text ? JSON.parse(text) : null;
  } catch {
    payload = text;
  }
  return { response, payload };
}

// Creates an active weekday event through the API and returns its full
// definition (slot groups included) so specs can seed responses by slot
// index. `overrides` replaces any field of the default payload.
// `startingAvailability` is deliberately left out so these events take the
// product default (everyone starts Available); a spec that needs the legacy
// Busy start passes `{ startingAvailability: "busy" }`.
async function createEvent(request, token, overrides) {
  const created = await apiJson(request, "POST", "/events", token, {
    startTime: "09:00",
    endTime: "17:00",
    slotMinutes: 30,
    days: [1, 2, 3, 4, 5],
    mode: "inperson",
    location: "Calendar Room",
    participantViewPermission: "realtime",
    daySelectionType: "days_of_week",
    specificDates: [],
    responseDeadline: new Date(Date.now() + 5 * DAY_MS).toISOString(),
    timezone: "UTC",
    remindersEnabled: false,
    reminderHoursBefore: 24,
    accessMode: "invite_only",
    meetingDurationMinutes: 60,
    status: "active",
    ...overrides,
  });
  expect(created.response.status()).toBe(201);
  const definition = await apiJson(
    request,
    "GET",
    `/events?code=${created.payload.event.code}`,
    token,
  );
  expect(definition.response.status()).toBe(200);
  return definition.payload.event;
}

module.exports = {
  apiJson,
  createEvent,
  datetimeLocalHoursFromNow,
  nextWeekdayDate,
};
