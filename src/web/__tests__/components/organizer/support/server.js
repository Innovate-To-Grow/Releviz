import { useAuth } from "@/components/auth/AuthContext";
import { connectLiveStream } from "@/lib/live/liveStream";
import {
  fetchEvent,
  fetchEventActivity,
  fetchEventResults,
} from "@/lib/api/events";
import { createManagedParticipant } from "@/lib/api/participants";
import {
  fetchRoster,
  fetchRosterSchedule,
  patchRosterBulk,
  patchRosterParticipant,
  sendRosterInvitations,
} from "@/lib/api/roster";
import {
  organizer,
  rosterListing,
  baseActivity,
  event,
} from "@/__tests__/components/organizer/support/event";

// The event streams the workspace opened in the current test, oldest
// first: the fake connection records the handlers it was given so a test
// can push the server's frames, and its `close` is a spy. Nothing is pushed
// unless a test does it, so the workspace polls as it would without a
// server that streams.

export let streams = [];

export const resetServer = () => {
  jest.resetAllMocks();
  streams = [];
  connectLiveStream.mockImplementation((handlers) => {
    const stream = { handlers, close: jest.fn() };
    streams.push(stream);
    return stream;
  });
  window.history.replaceState({}, "", "/event?code=BIG1000");
  window.sessionStorage.clear();
  window.localStorage.clear();
  window.matchMedia = jest.fn().mockReturnValue({ matches: false });
  HTMLElement.prototype.scrollIntoView = jest.fn();
  global.IntersectionObserver = class IntersectionObserver {
    constructor(callback) {
      this.callback = callback;
    }

    observe(target) {
      this.callback([{ isIntersecting: true, target }]);
    }

    unobserve() {}

    disconnect() {}
  };
  useAuth.mockReturnValue({
    user: organizer,
    loading: false,
    getToken: jest.fn().mockResolvedValue("token"),
  });
  Object.defineProperty(globalThis, "crypto", {
    configurable: true,
    value: { randomUUID: jest.fn().mockReturnValue("request-key") },
  });
  fetchRoster.mockResolvedValue(rosterListing());
  fetchEventActivity.mockResolvedValue(baseActivity);
  patchRosterParticipant.mockResolvedValue({
    participant: { id: "roster-1", included: false, version: 2 },
    resultsRevision: 4,
  });
  patchRosterBulk.mockResolvedValue({
    updatedCount: 1,
    matchedCount: 1,
    resultsRevision: 4,
  });
  // Only Ada's schedule is known; asking for anyone else (the add panel
  // looking up a person the listing does not show) fails.
  fetchRosterSchedule.mockImplementation((_code, participantId) =>
    participantId === "roster-1" || participantId === "member-1"
      ? Promise.resolve({
          participant: {
            id: "roster-1",
            memberId: "member-1",
            name: "Ada Faculty",
            accountAccess: "temporary",
            version: 1,
          },
          schedule: {
            availabilityInperson: [0, 1],
            availabilityVirtual: [1, 0],
            submitted: false,
            version: 1,
          },
        })
      : Promise.reject(
          Object.assign(new Error("Participant not found"), { status: 404 }),
        ),
  );
  createManagedParticipant.mockResolvedValue({
    participant: {
      id: "manual-1",
      memberId: "manual-1",
      name: "Manual Person",
      email: "manual@example.com",
      accountAccess: "temporary",
      canOrganizerEditAvailability: true,
      invitationStatus: "not_sent",
      version: 1,
    },
    created: true,
    memberCreated: true,
    // Adding never emails: invitations are reviewed and sent afterwards.
    autoInvitedCount: 0,
    deliveryRequest: null,
  });
  // The invitation review for one person, then the send it confirms.
  sendRosterInvitations.mockImplementation((_code, options) =>
    Promise.resolve(
      options.preview
        ? {
            preview: true,
            requestedCount: 1,
            willSend: 1,
            skipped: {
              alreadyInvited: 0,
              noEmail: 0,
              organizer: 0,
              inFlight: 0,
            },
            email: {
              from: "noreply@releviz.local",
              replyTo: "",
              to: "Manual Person <manual@example.com>",
              subject: "You're invited to Big event",
              html: "<!doctype html><p>Pick your times</p>",
              text: "Pick your times",
              attachments: [],
            },
            sample: { name: "Manual Person", email: "manual@example.com" },
          }
        : {
            queuedCount: 1,
            skipped: {},
            deliveryRequest: {
              id: "manual-delivery",
              operation: "invitation",
              recipientCount: 1,
              delivery: { total: 1, pending: 1, sent: 0 },
            },
          },
    ),
  );
  fetchEventResults.mockResolvedValue({
    status: "fresh",
    requestedRevision: 3,
    computedRevision: 3,
    generatedAt: "2026-08-20T08:00:00Z",
    results: {
      recommendations: [
        {
          rank: 1,
          label: "Thursday 9:00 AM",
          channel: "inperson",
          suggestedStartsAt: "2026-08-20T09:00:00Z",
          suggestedEndsAt: "2026-08-20T10:00:00Z",
          weightedAvailability: 0.9,
          unweightedAvailability: 0.8,
          fullyAvailableParticipantTotal: 700,
        },
      ],
    },
  });
  fetchEvent.mockResolvedValue({ event: { ...event, version: 3 } });
};
