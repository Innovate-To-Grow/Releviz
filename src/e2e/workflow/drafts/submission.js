const { expect } = require("@playwright/test");
const { recomputeEventResults } = require("../../helpers/backend");
const { nextWeekdayDate, apiJson } = require("../../helpers/events");
const { findInvitation } = require("../../workspace/email");

async function submitAndCheckResults({
  fixture,
  request,
  response,
  recovery,
  attendee,
}) {
  const { eventDefinition, eventCode, organizerSession, participantEmail } =
    fixture;
  const { participantSession, cell } = response;
  const { concurrentUpdate } = recovery;
  const { participantPage } = attendee;

  const finalDate = nextWeekdayDate();
  const finalDayIndex = new Date(`${finalDate}T00:00:00Z`).getUTCDay();
  const finalDayGroup = eventDefinition.slotGroups.find(
    (group) => group.weekday === finalDayIndex,
  );
  expect(finalDayGroup).toBeTruthy();
  const availableSlots = finalDayGroup.slots.filter(
    (slot) => slot.localStart >= "09:00" && slot.localStart < "11:00",
  );
  expect(availableSlots).toHaveLength(4);
  const schedule = Array(eventDefinition.slotCount).fill(0);
  for (const slot of availableSlots) schedule[slot.index] = 1;
  const savedFinalDraft = await apiJson(
    request,
    "PUT",
    `/events/participants/update?code=${eventCode}&participantId=${participantSession.user.id}`,
    participantSession.access,
    {
      availabilityInperson: schedule,
      availabilityVirtual: schedule,
      submitted: 0,
      expectedVersion: concurrentUpdate.payload.participant.version,
    },
  );
  expect(savedFinalDraft.response.status()).toBe(200);
  await participantPage.reload();
  await expect(
    participantPage.getByText(/Welcome, Pat Participant/),
  ).toBeVisible();
  await expect(cell(availableSlots[0].index)).toHaveAttribute(
    "aria-selected",
    "true",
  );
  await participantPage
    .getByRole("button", { name: "Submit Availability" })
    .click();
  await expect(participantPage.getByText("Schedule submitted.")).toBeVisible();

  const submittedSchedule = await apiJson(
    request,
    "GET",
    `/events/participants?code=${eventCode}`,
    participantSession.access,
  );
  expect(submittedSchedule.response.status()).toBe(200);
  const submittedParticipant = submittedSchedule.payload.participants.find(
    (participant) => participant.id === participantSession.user.id,
  );
  expect(submittedParticipant.submitted).toBe(1);
  expect(submittedParticipant.availabilityInperson).toEqual(schedule);
  const registeredInvitation = await findInvitation(
    request,
    eventCode,
    organizerSession,
    participantEmail,
  );
  expect(registeredInvitation.status).toBe("submitted");
  expect(registeredInvitation.submittedAt).toBeTruthy();

  recomputeEventResults(eventCode);
  const officialResults = await apiJson(
    request,
    "GET",
    `/events/results?code=${eventCode}`,
    organizerSession.access,
  );
  expect(officialResults.response.status()).toBe(200);
  expect(officialResults.payload.results.countedResponseTotal).toBe(1);
  expect(officialResults.payload.results.unansweredParticipantTotal).toBe(1);
  expect(
    officialResults.payload.results.channels.inperson.weighted[
      availableSlots[0].index
    ],
  ).toBe(1);
  expect(officialResults.payload.results.recommendations[0]).toEqual(
    expect.objectContaining({
      rank: 1,
      channel: "inperson",
      slotIndex: availableSlots[0].index,
      endSlotIndex: availableSlots[1].index,
      durationMinutes: 60,
      weightedAvailability: 1,
    }),
  );

  const participantOwnOnlyResults = await apiJson(
    request,
    "GET",
    `/events/results?code=${eventCode}`,
    participantSession.access,
  );
  expect(participantOwnOnlyResults.response.status()).toBe(403);
  const participantOwnOnlySchedules = await apiJson(
    request,
    "GET",
    `/events/participants?code=${eventCode}`,
    participantSession.access,
  );
  expect(participantOwnOnlySchedules.response.status()).toBe(200);
  expect(participantOwnOnlySchedules.payload.participants).toHaveLength(1);
  expect(participantOwnOnlySchedules.payload.participants[0].id).toBe(
    participantSession.user.id,
  );

  return { schedule };
}

module.exports = { submitAndCheckResults };
