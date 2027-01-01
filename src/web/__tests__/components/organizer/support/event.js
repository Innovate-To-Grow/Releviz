export const organizer = { id: "organizer-1", displayName: "Organizer" };

export const event = {
  code: "BIG1000",
  name: "Campus scheduling",
  organizerUserId: organizer.id,
  status: "active",
  version: 2,
  accessMode: "invite_only",
  meetingDurationMinutes: 60,
  resultsRevision: 3,
  slotMinutes: 30,
  slotCount: 2,
  mode: "mixed",
  timezone: "UTC",
  location: "Room 1",
  blockedSlots: {},
  slotGroups: [
    {
      key: "2026-08-20",
      slots: [
        {
          index: 0,
          startsAt: "2026-08-20T09:00:00Z",
          endsAt: "2026-08-20T09:30:00Z",
        },
        {
          index: 1,
          startsAt: "2026-08-20T09:30:00Z",
          endsAt: "2026-08-20T10:00:00Z",
        },
      ],
    },
  ],
};

// The digest that matches the default roster, results, and event mocks, so
// a live-sync pass finds nothing to reload unless a test moves a section.

export const rosterActivity = {
  total: 1,
  submitted: 0,
  changedAt: "2026-08-20T07:00:00Z",
};

// The default listing: one temporary participant in Faculty, nobody invited
// yet, and the whole-list counts the header and the Email menu read.

export function rosterListing(extra = {}) {
  return {
    participants: [
      {
        id: "roster-1",
        memberId: "member-1",
        name: "Ada Faculty",
        email: "ada@example.com",
        group: "Faculty",
        groups: [{ id: 11, name: "Faculty" }],
        allGroups: false,
        weight: 0.8,
        included: true,
        submitted: false,
        accountAccess: "temporary",
        canOrganizerEditAvailability: true,
        invitationStatus: "not_sent",
        version: 1,
      },
    ],
    pagination: { page: 1, pageSize: 50, total: 1, pages: 1 },
    stats: {
      total: 1,
      submitted: 0,
      notSubmitted: 1,
      included: 1,
      excluded: 0,
      groups: [
        { id: 11, name: "Faculty", count: 1, weight: 0.8, included: true },
      ],
    },
    overall: {
      total: 1,
      submitted: 0,
      notSubmitted: 1,
      included: 1,
      excluded: 0,
      notInvited: 1,
      sending: 0,
      failed: 0,
      noEmail: 0,
      remindable: 1,
    },
    activity: rosterActivity,
    ...extra,
  };
}

export const baseActivity = {
  event: { version: 2, status: "active", resultsRevision: 3 },
  results: {
    status: "fresh",
    requestedRevision: 3,
    computedRevision: 3,
    generatedAt: "2026-08-20T08:00:00Z",
  },
  roster: rosterActivity,
};

export function activityWith({ event: eventPart, results, roster } = {}) {
  return {
    event: { ...baseActivity.event, ...eventPart },
    results: { ...baseActivity.results, ...results },
    roster: { ...baseActivity.roster, ...roster },
  };
}
