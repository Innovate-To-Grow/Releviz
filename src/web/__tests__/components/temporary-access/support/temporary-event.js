// Most of these flows exercise the legacy Busy start (paint Available over
// empty slots); the Available default has its own tests below.

export const event = {
  code: "ABC123",
  name: "Design review",
  mode: "inperson",
  status: "active",
  startingAvailability: "busy",
  responseDeadline: "2099-01-01T00:00:00Z",
  slotCount: 2,
  slotGroups: [
    {
      key: "mon",
      label: "Monday",
      slots: [
        { index: 0, localStart: "09:00", localEnd: "09:30" },
        { index: 1, localStart: "09:30", localEnd: "10:00" },
      ],
    },
  ],
};

// A hybrid event with one organizer-blocked slot per day (indices 1 and 3).

export const blockedEvent = {
  ...event,
  mode: "mixed",
  slotCount: 4,
  slotGroups: [
    {
      key: "mon",
      label: "Monday",
      slots: [
        { index: 0, localStart: "09:00", localEnd: "09:30", blocked: false },
        { index: 1, localStart: "09:30", localEnd: "10:00", blocked: true },
      ],
    },
    {
      key: "tue",
      label: "Tuesday",
      slots: [
        { index: 2, localStart: "09:00", localEnd: "09:30" },
        { index: 3, localStart: "09:30", localEnd: "10:00", blocked: true },
      ],
    },
  ],
};

export const BLOCKED_NOTE =
  "Grey striped times are blocked by the organizer and do not apply to this event.";

export function participant(overrides = {}) {
  return {
    id: "person-1",
    name: "Temporary Taylor",
    availabilityInperson: [0, 0],
    availabilityVirtual: [0, 0],
    submitted: false,
    version: 1,
    ...overrides,
  };
}

export function session(overrides = {}) {
  return {
    event,
    participant: participant(),
    email: "taylor@example.com",
    ...overrides,
  };
}
