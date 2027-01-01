const { expect } = require("@playwright/test");
const { apiJson } = require("../helpers/events");

// Adds a managed participant, without inviting them, and submits the given
// availability. `inperson` and `virtual` list the slot indices the person is
// free for. Nobody is invited, so finalizing never depends on how far the
// email worker has got.
async function submitResponse(
  request,
  token,
  event,
  { name, email, inperson = [], virtual = [], weight = null },
) {
  const created = await apiJson(
    request,
    "POST",
    `/events/participants/managed?code=${event.code}`,
    token,
    {
      name,
      email,
      sendInvitation: false,
      idempotencyKey: crypto.randomUUID(),
    },
  );
  expect(created.response.status()).toBe(201);
  const participant = created.payload.participant;
  const schedule = await apiJson(
    request,
    "GET",
    `/events/roster/${participant.id}/schedule?code=${event.code}`,
    token,
  );
  expect(schedule.response.status()).toBe(200);
  const version =
    schedule.payload.schedule?.version ?? schedule.payload.participant?.version;
  const toArray = (indices) =>
    Array.from({ length: event.slotCount }, (_, index) =>
      indices.includes(index) ? 1 : 0,
    );
  const updated = await apiJson(
    request,
    "PUT",
    `/events/participants/update?code=${event.code}&participantId=${participant.id}`,
    token,
    {
      availabilityInperson: toArray(inperson),
      availabilityVirtual: toArray(virtual),
      submitted: 1,
      expectedVersion: version,
    },
  );
  expect(updated.response.status()).toBe(200);
  if (weight !== null) {
    const roster = await apiJson(
      request,
      "GET",
      `/events/roster?code=${event.code}&search=${encodeURIComponent(email)}&pageSize=5`,
      token,
    );
    const row = roster.payload.participants.find(
      (entry) => entry.email === email,
    );
    expect(row).toBeTruthy();
    const patched = await apiJson(
      request,
      "PATCH",
      `/events/roster/${row.id}?code=${event.code}`,
      token,
      { weight, expectedVersion: row.version },
    );
    expect(patched.response.status()).toBe(200);
  }
  return participant;
}

function slotIndex(event, groupKey, localStart) {
  const group = event.slotGroups.find((entry) => entry.key === groupKey);
  const slot = group?.slots.find((entry) => entry.localStart === localStart);
  if (!slot) throw new Error(`No slot ${groupKey} ${localStart}`);
  return slot.index;
}

module.exports = { slotIndex, submitResponse };
