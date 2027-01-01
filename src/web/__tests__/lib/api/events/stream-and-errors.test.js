/**
 * @jest-environment jsdom
 */

import { writeAuthSession } from "@/lib/api/config";
import { fetchDashboardEvents } from "@/lib/api/dashboard";
import {
  confirmFinalMeeting,
  createEvent,
  deleteEvent,
  duplicateEvent,
  fetchDeliveryRequest,
  fetchEvent,
  fetchEventActivity,
  fetchEventResults,
  fetchFinalization,
  fetchInvitations,
  markInvitationOpened,
  openEventStream,
  previewFinalMeeting,
  sendInvitations,
  sendReminders,
  retryDeliveryRequest,
  updateEvent,
  updateEventLifecycle,
} from "@/lib/api/events";
import {
  cancelRosterImport,
  commitRosterImport,
  configureRosterImport,
  createRosterGroup,
  createRosterImport,
  deleteRosterGroup,
  fetchRoster,
  fetchRosterGroups,
  fetchRosterImportRows,
  fetchRosterSchedule,
  patchRosterBulk,
  patchRosterParticipant,
  renameRosterGroup,
  sendRosterInvitations,
} from "@/lib/api/roster";
import {
  deleteParticipant,
  fetchCurrentParticipant,
  fetchParticipants,
  fetchParticipantsIncludeHidden,
  joinEvent,
  unhideParticipant,
  updateParticipant,
} from "@/lib/api/participants";
import { resetBusiness } from "@/__tests__/lib/api/support/business";
import { jsonResponse } from "@/__tests__/lib/api/support/responses";

describe("business API helpers", () => {
  beforeEach(resetBusiness);

  test("openEventStream asks for the event stream and hands back the raw response", async () => {
    writeAuthSession({ access: "tok", user: { id: "u" } });
    const response = { ok: true, status: 200, body: {}, json: jest.fn() };
    global.fetch.mockResolvedValue(response);
    const controller = new AbortController();

    await expect(
      openEventStream("ABC 123", { signal: controller.signal }),
    ).resolves.toBe(response);
    expect(global.fetch).toHaveBeenCalledTimes(1);
    expect(global.fetch).toHaveBeenCalledWith(
      expect.stringContaining("/events/stream?code=ABC%20123"),
      expect.objectContaining({
        signal: controller.signal,
        credentials: "include",
        headers: {
          Accept: "text/event-stream",
          Authorization: "Bearer tok",
        },
      }),
    );
    // The body is the caller's to read, so nothing has touched it.
    expect(response.json).not.toHaveBeenCalled();

    // Without a signal the request is simply not abortable.
    await expect(openEventStream("ABC 123")).resolves.toBe(response);
    expect(global.fetch).toHaveBeenLastCalledWith(
      expect.stringContaining("/events/stream?code=ABC%20123"),
      expect.objectContaining({ signal: undefined, credentials: "include" }),
    );
  });

  test("business API helpers throw extracted errors", async () => {
    global.fetch.mockResolvedValue(
      jsonResponse({ error: "nope" }, { status: 400 }),
    );
    await expect(createEvent({ name: "Bad" })).rejects.toThrow("nope");
    await expect(fetchDashboardEvents()).rejects.toThrow("nope");
    await expect(fetchEvent("BAD")).rejects.toThrow("nope");
    await expect(updateEvent("BAD", {})).rejects.toThrow("nope");
    await expect(duplicateEvent("BAD", {})).rejects.toThrow("nope");
    await expect(deleteEvent("BAD", {})).rejects.toThrow("nope");
    await expect(fetchEventResults("BAD")).rejects.toThrow("nope");
    await expect(fetchEventActivity("BAD")).rejects.toThrow("nope");
    await expect(previewFinalMeeting("BAD", {})).rejects.toThrow("nope");
    await expect(confirmFinalMeeting("BAD", {})).rejects.toThrow("nope");
    await expect(fetchFinalization("BAD")).rejects.toThrow("nope");
    await expect(
      updateEventLifecycle("BAD", { status: "closed", expectedVersion: 1 }),
    ).rejects.toThrow("nope");
    await expect(fetchInvitations("BAD")).rejects.toThrow("nope");
    await expect(markInvitationOpened("BAD", "token")).rejects.toThrow("nope");
    await expect(
      sendInvitations("BAD", { emails: [], idempotencyKey: "invite-key" }),
    ).rejects.toThrow("nope");
    await expect(
      sendReminders("BAD", { idempotencyKey: "reminder-key" }),
    ).rejects.toThrow("nope");
    await expect(fetchDeliveryRequest("bad-request")).rejects.toThrow("nope");
    await expect(retryDeliveryRequest("bad-request")).rejects.toThrow("nope");
    await expect(
      createRosterImport("BAD", { pastedText: "bad" }),
    ).rejects.toThrow("nope");
    await expect(configureRosterImport("BAD", "import", {})).rejects.toThrow(
      "nope",
    );
    await expect(fetchRosterImportRows("BAD", "import")).rejects.toThrow(
      "nope",
    );
    await expect(commitRosterImport("BAD", "import", {})).rejects.toThrow(
      "nope",
    );
    await expect(cancelRosterImport("BAD", "import")).rejects.toThrow("nope");
    await expect(fetchRoster("BAD")).rejects.toThrow("nope");
    await expect(fetchRosterSchedule("BAD", "participant")).rejects.toThrow(
      "nope",
    );
    await expect(
      patchRosterParticipant("BAD", "participant", {}),
    ).rejects.toThrow("nope");
    await expect(patchRosterBulk("BAD", {})).rejects.toThrow("nope");
    await expect(fetchRosterGroups("BAD")).rejects.toThrow("nope");
    await expect(createRosterGroup("BAD", { name: "x" })).rejects.toThrow(
      "nope",
    );
    await expect(
      renameRosterGroup("BAD", "group", { name: "x" }),
    ).rejects.toThrow("nope");
    await expect(deleteRosterGroup("BAD", "group")).rejects.toThrow("nope");
    await expect(
      sendRosterInvitations("BAD", {
        participantIds: ["p"],
        resend: false,
        idempotencyKey: "roster-invite-key",
      }),
    ).rejects.toThrow("nope");
    await expect(fetchParticipants("BAD")).rejects.toThrow("nope");
    await expect(fetchCurrentParticipant("BAD")).rejects.toThrow("nope");
    await expect(joinEvent("BAD")).rejects.toThrow("nope");
    await expect(updateParticipant("BAD", "p", {})).rejects.toThrow("nope");
    await expect(fetchParticipantsIncludeHidden("BAD")).rejects.toThrow("nope");
    await expect(unhideParticipant("BAD", "p")).rejects.toThrow("nope");
    await expect(deleteParticipant("BAD", "p")).rejects.toThrow("nope");
  });
});
