export function unwrapAccessPayload(payload = {}) {
  const session =
    payload.session && typeof payload.session === "object"
      ? payload.session
      : {};
  return {
    event: payload.event || session.event || null,
    participant: payload.participant || session.participant || null,
    email: payload.email || session.email || "",
  };
}

export function scheduleLength(event, participant) {
  if (Number.isInteger(event?.slotCount) && event.slotCount >= 0)
    return event.slotCount;
  const largestIndex = (event?.slotGroups || []).reduce(
    (largest, group) =>
      Math.max(
        largest,
        ...(group?.slots || []).map((slot) =>
          Number.isInteger(slot?.index) ? slot.index : -1,
        ),
      ),
    -1,
  );
  return Math.max(
    largestIndex + 1,
    participant?.availabilityInperson?.length || 0,
    participant?.availabilityVirtual?.length || 0,
  );
}

function normalizedSchedule(values, length) {
  return Array.from({ length }, (_, index) => Number(values?.[index] || 0));
}

export function restoreSchedule(bufferRef, event, participant) {
  const length = scheduleLength(event, participant);
  const inperson = normalizedSchedule(participant.availabilityInperson, length);
  const virtual = normalizedSchedule(participant.availabilityVirtual, length);
  bufferRef.current.restore(participant, inperson, virtual);
}
