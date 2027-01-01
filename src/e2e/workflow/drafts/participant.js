const { apiJson } = require("../../helpers/events");

async function readParticipant(request, eventCode, participantSession) {
  const draftState = await apiJson(
    request,
    "GET",
    `/events/participants?code=${eventCode}`,
    participantSession.access,
  );
  return draftState.payload.participants.find(
    (person) => person.id === participantSession.user.id,
  );
}

module.exports = { readParticipant };
