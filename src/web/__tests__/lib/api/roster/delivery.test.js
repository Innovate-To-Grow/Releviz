/**
 * @jest-environment jsdom
 */

import { sendReminders } from "@/lib/api/events";
import { sendRosterInvitations } from "@/lib/api/roster";
import { resetBusiness } from "@/__tests__/lib/api/support/business";
import {
  jsonResponse,
  textResponse,
} from "@/__tests__/lib/api/support/responses";

describe("business API helpers", () => {
  beforeEach(resetBusiness);

  test("roster invitation sends expose throttling, closed events, and HTTP fallbacks", async () => {
    const payload = {
      participantIds: ["participant-1"],
      resend: false,
      idempotencyKey: "roster-invite-key",
    };
    global.fetch
      .mockResolvedValueOnce(
        jsonResponse(
          {
            deliveryRequest: { id: "dr-1", recipientCount: 1 },
            requestedCount: 1,
            queuedCount: 1,
            skippedCount: 0,
            idempotent: false,
          },
          { status: 202 },
        ),
      )
      .mockResolvedValueOnce(
        jsonResponse(
          { detail: "Request was throttled. Expected available in 9 seconds." },
          { status: 429 },
        ),
      )
      .mockResolvedValueOnce(
        jsonResponse(
          {
            error: "Responses are closed",
            errorCode: "event_not_active",
            event: { code: "ABC", status: "closed" },
          },
          { status: 409 },
        ),
      )
      .mockResolvedValueOnce(textResponse("gateway", { status: 502 }));

    await expect(
      sendRosterInvitations("ABC", payload, "tok"),
    ).resolves.toMatchObject({ queuedCount: 1, skippedCount: 0 });
    await expect(
      sendRosterInvitations("ABC", payload, "tok"),
    ).rejects.toMatchObject({
      message: "Request was throttled. Expected available in 9 seconds.",
      status: 429,
      code: null,
      event: null,
    });
    await expect(
      sendRosterInvitations("ABC", payload, "tok"),
    ).rejects.toMatchObject({
      message: "Responses are closed",
      status: 409,
      code: "event_not_active",
      event: { code: "ABC", status: "closed" },
    });
    await expect(
      sendRosterInvitations("ABC", payload, "tok"),
    ).rejects.toMatchObject({
      message: "HTTP 502",
      status: 502,
      code: null,
      event: null,
    });
  });

  test("roster invitation and reminder requests send only the keys they are given", async () => {
    global.fetch.mockResolvedValue(
      jsonResponse({ preview: true, willSend: 2, skipped: {} }),
    );

    await sendRosterInvitations(
      "ABC",
      {
        filter: { invitationStatus: "not_sent" },
        preview: true,
        resend: false,
      },
      "tok",
    );
    expect(global.fetch).toHaveBeenLastCalledWith(
      "/events/roster/invitations?code=ABC",
      expect.objectContaining({
        method: "POST",
        body: JSON.stringify({
          filter: { invitationStatus: "not_sent" },
          resend: false,
          preview: true,
        }),
      }),
    );

    // An omitted selection sends an empty body rather than `undefined` keys.
    await sendRosterInvitations("ABC", undefined, "tok");
    expect(global.fetch).toHaveBeenLastCalledWith(
      "/events/roster/invitations?code=ABC",
      expect.objectContaining({ body: "{}" }),
    );

    await sendReminders("ABC", { preview: true }, "tok");
    expect(global.fetch).toHaveBeenLastCalledWith(
      "/events/reminders?code=ABC",
      expect.objectContaining({
        method: "POST",
        body: JSON.stringify({ preview: true }),
      }),
    );
    await sendReminders("ABC", undefined, "tok");
    expect(global.fetch).toHaveBeenLastCalledWith(
      "/events/reminders?code=ABC",
      expect.objectContaining({ body: "{}" }),
    );
  });
});
