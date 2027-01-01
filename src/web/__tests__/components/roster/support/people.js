// The drawer flows below paint Available over a Busy start; the Available
// default (Busy brush) has its own test.

export const event = {
  code: "ROSTER1",
  name: "Roster drawer",
  status: "active",
  mode: "mixed",
  startingAvailability: "busy",
  slotCount: 3,
  responseDeadline: null,
  remindersEnabled: false,
  reminderHoursBefore: 24,
  slotGroups: [
    {
      key: "weekday:1",
      label: "Mon",
      weekday: 1,
      slots: [
        { index: 0, localStart: "09:00", localEnd: "09:30" },
        { index: 1, localStart: "09:30", localEnd: "10:00" },
        { index: 2, localStart: "10:00", localEnd: "10:30" },
      ],
    },
  ],
};

export const groupStats = [
  { id: 11, name: "Faculty", count: 1, weight: 1, included: true },
  { id: 12, name: "Students", count: 0, weight: null, included: null },
];

export function participant(overrides = {}) {
  return {
    id: "p-1",
    memberId: "m-1",
    name: "Temp Person",
    email: "temp@example.com",
    phone: "",
    group: "Faculty",
    groups: [{ id: 11, name: "Faculty" }],
    allGroups: false,
    weight: 1,
    included: true,
    submitted: false,
    version: 4,
    accountAccess: "temporary",
    organizerManaged: false,
    canOrganizerEditAvailability: true,
    canOrganizerEditEmail: true,
    isOrganizer: false,
    invitationStatus: "sent",
    invitationDelivery: null,
    ...overrides,
  };
}

export const second = participant({
  id: "p-2",
  memberId: "m-2",
  name: "Second Person",
  email: "second@example.com",
  group: "",
  groups: [],
  submitted: true,
  invitationStatus: "not_sent",
});

export function rosterResponse(participants, extra = {}) {
  const submitted = participants.filter((entry) => entry.submitted).length;
  const excluded = participants.filter(
    (entry) => entry.included === false,
  ).length;
  const counts = {
    total: participants.length,
    submitted,
    notSubmitted: participants.length - submitted,
    included: participants.length - excluded,
    excluded,
  };
  return {
    participants,
    pagination: {
      page: 1,
      pageSize: 50,
      total: participants.length,
      pages: 1,
    },
    stats: { ...counts, groups: groupStats },
    overall: {
      ...counts,
      notInvited: participants.filter(
        (entry) => entry.invitationStatus === "not_sent",
      ).length,
      sending: 0,
      failed: 0,
      noEmail: 0,
      remindable: 3,
    },
    organizerOnRoster: true,
    ...extra,
  };
}

export function scheduleResponse(overrides = {}) {
  return {
    participant: {
      id: "p-1",
      memberId: "m-1",
      name: "Temp Person",
      included: true,
      version: 4,
    },
    schedule: {
      availabilityInperson: [0, 1, 0],
      availabilityVirtual: [1, 0, 0],
      submitted: 0,
      version: 4,
    },
    ...overrides,
  };
}
