export const member = { id: "member-1", displayName: "Morgan Member" };

const slots = [
  {
    key: "2026-08-18",
    label: "Tuesday",
    slots: [
      {
        index: 0,
        startsAt: "2026-08-18T09:00:00Z",
        endsAt: "2026-08-18T09:30:00Z",
      },
      {
        index: 1,
        startsAt: "2026-08-18T09:30:00Z",
        endsAt: "2026-08-18T10:00:00Z",
      },
    ],
  },
];

// Two days with one organizer-blocked slot each (indices 1 and 3).

export const blockedSlots = [
  {
    key: "2026-08-18",
    label: "Tuesday",
    slots: [
      {
        index: 0,
        startsAt: "2026-08-18T09:00:00Z",
        endsAt: "2026-08-18T09:30:00Z",
        blocked: false,
      },
      {
        index: 1,
        startsAt: "2026-08-18T09:30:00Z",
        endsAt: "2026-08-18T10:00:00Z",
        blocked: true,
      },
    ],
  },
  {
    key: "2026-08-19",
    label: "Wednesday",
    slots: [
      {
        index: 2,
        startsAt: "2026-08-19T09:00:00Z",
        endsAt: "2026-08-19T09:30:00Z",
      },
      {
        index: 3,
        startsAt: "2026-08-19T09:30:00Z",
        endsAt: "2026-08-19T10:00:00Z",
        blocked: true,
      },
    ],
  },
];

export const BLOCKED_NOTE =
  "Grey striped times are blocked by the organizer and do not apply to this event.";

// The legacy Busy start (paint Available over empty slots) keeps these
// long-running flows readable; the Available default has its own tests.

export const baseEvent = {
  code: "EVENT123",
  name: "Planning session",
  mode: "mixed",
  location: "Room 4",
  status: "active",
  startingAvailability: "busy",
  version: 3,
  timezone: "UTC",
  slotMinutes: 30,
  slotGroups: slots,
  responseDeadline: "2099-08-20T17:00:00Z",
  participantViewPermission: "realtime",
  daySelectionType: "specific_dates",
  finalMeeting: null,
};

export const sharedResults = {
  countedResponseTotal: 2,
  unansweredParticipantTotal: 1,
  excludedParticipantTotal: 1,
  calculationBasis: { weighted: { totalWeight: 1.5 } },
  channels: {
    inperson: { weighted: [1, 0.5], unweighted: [1, 0.5] },
    virtual: { weighted: [0.5, 1], unweighted: [0.5, 1] },
  },
  recommendations: [
    {
      rank: 1,
      label: "Tue, Aug 18, 9:00 AM",
      channel: "inperson",
      slotIndex: 0,
      suggestedStartsAt: "2026-08-18T09:00:00Z",
      suggestedEndsAt: "2026-08-18T09:30:00Z",
      weightedAvailability: 1,
      fullyAvailableParticipantTotal: 2,
    },
  ],
  recommendationBasis: { status: "ranked" },
};
