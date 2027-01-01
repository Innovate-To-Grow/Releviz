/**
 * @jest-environment jsdom
 */

import { resetBusiness } from "@/__tests__/lib/api/support/business";
import { jsonResponse } from "@/__tests__/lib/api/support/responses";
import {
  exerciseEventApi,
  expectEventCreation,
  expectEventChanges,
} from "@/__tests__/lib/api/requests/events";
import {
  exerciseInvitationApi,
  expectDeliveryRequests,
  expectInvitationsAndReminders,
} from "@/__tests__/lib/api/requests/invitations";
import {
  exerciseRosterApi,
  expectRosterRemovals,
  expectRosterRequests,
} from "@/__tests__/lib/api/requests/roster";
import {
  exerciseParticipantApi,
  expectManagedParticipant,
} from "@/__tests__/lib/api/requests/participants";

describe("business API helpers", () => {
  beforeEach(resetBusiness);

  test("dashboard, events, participants, and weights build expected requests", async () => {
    global.fetch.mockResolvedValue(jsonResponse({ ok: true }));

    await exerciseEventApi();
    await exerciseInvitationApi();
    await exerciseRosterApi();
    await exerciseParticipantApi();

    const urls = global.fetch.mock.calls.map(([url]) => url);
    expectRosterRemovals();
    expectEventCreation(urls);
    expectManagedParticipant();
    expectEventChanges(urls);
    expectDeliveryRequests(urls);
    expectRosterRequests(urls);
    expectInvitationsAndReminders();
    expect(urls).toContain(
      "/events/participants?code=ABC%20123&includeHidden=true",
    );
    expect(urls).toContain(
      "/events/participants/update/unhide?code=ABC%20123&participantId=user%201",
    );
  });
});
