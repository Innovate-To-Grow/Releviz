export const OWNED_RESPONSE_CODES = new Set([
  "organizer_edit_participant_owned",
  "organizer_edit_full_account", // legacy backend during a split release
]);

export function ownedResponseMessage(name) {
  return `${name} now manages their own response, so you can no longer edit their schedule.`;
}

export function participantFromSchedule(data, slotCount) {
  const summary = data.participant || {};
  const schedule = data.schedule || {};
  const participantId = summary.memberId || summary.member_id || summary.id;
  return {
    ...summary,
    id: participantId,
    rosterId: summary.id,
    rowVersion: summary.version,
    name: summary.name || "Participant",
    inpersonArray: Array.isArray(schedule.availabilityInperson)
      ? schedule.availabilityInperson.map(Number)
      : Array(slotCount).fill(0),
    virtualArray: Array.isArray(schedule.availabilityVirtual)
      ? schedule.availabilityVirtual.map(Number)
      : Array(slotCount).fill(0),
    submitted: Boolean(schedule.submitted),
    version: schedule.version ?? summary.version,
  };
}

export function sameArrays(left, right) {
  return JSON.stringify(left) === JSON.stringify(right);
}
