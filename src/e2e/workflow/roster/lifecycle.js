const { expect } = require("@playwright/test");
const { apiJson, datetimeLocalHoursFromNow } = require("../../helpers/events");

async function closeAndReactivate({
  request,
  roster,
  fixture,
  response,
  submitted,
}) {
  const { rosterParticipant } = roster;
  const { eventCode, organizerSession } = fixture;
  const { participantSession } = response;
  const { schedule } = submitted;

  const deniedRosterPatch = await apiJson(
    request,
    "PATCH",
    `/events/roster/${rosterParticipant.id}?code=${eventCode}`,
    participantSession.access,
    { weight: 0.25, expectedVersion: rosterParticipant.version },
  );
  expect(deniedRosterPatch.response.status()).toBe(403);
  const organizerParticipantVersion = rosterParticipant.version;

  const eventState = await apiJson(
    request,
    "GET",
    `/events?code=${eventCode}`,
    organizerSession.access,
  );
  const closedEvent = await apiJson(
    request,
    "PUT",
    `/events/lifecycle?code=${eventCode}`,
    organizerSession.access,
    {
      status: "closed",
      expectedVersion: eventState.payload.event.version,
    },
  );
  expect(closedEvent.response.status()).toBe(200);
  expect(closedEvent.payload.event.status).toBe("closed");
  const duplicateClose = await apiJson(
    request,
    "PUT",
    `/events/lifecycle?code=${eventCode}`,
    organizerSession.access,
    {
      status: "closed",
      expectedVersion: eventState.payload.event.version,
    },
  );
  expect(duplicateClose.response.status()).toBe(200);
  expect(duplicateClose.payload.event.version).toBe(
    closedEvent.payload.event.version,
  );
  const lockedResponse = await apiJson(
    request,
    "PUT",
    `/events/participants/update?code=${eventCode}&participantId=${participantSession.user.id}`,
    participantSession.access,
    {
      availabilityInperson: schedule,
      expectedVersion: organizerParticipantVersion,
    },
  );
  expect(lockedResponse.response.status()).toBe(409);
  const reactivatedEvent = await apiJson(
    request,
    "PUT",
    `/events/lifecycle?code=${eventCode}`,
    organizerSession.access,
    {
      status: "active",
      expectedVersion: closedEvent.payload.event.version,
      responseDeadline: datetimeLocalHoursFromNow(72),
    },
  );
  expect(reactivatedEvent.response.status()).toBe(200);
  expect(reactivatedEvent.payload.event.status).toBe("active");

  return { organizerParticipantVersion };
}

module.exports = { closeAndReactivate };
