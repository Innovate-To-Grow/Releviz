/**
 * @jest-environment jsdom
 */

import { createManagedParticipant } from "@/lib/api/participants";
import { resetBusiness } from "@/__tests__/lib/api/support/business";
import { jsonResponse } from "@/__tests__/lib/api/support/responses";

describe("business API helpers", () => {
  beforeEach(resetBusiness);

  test("managed participant mutations preserve structured error details", async () => {
    global.fetch.mockResolvedValueOnce({
      ok: false,
      status: 409,
      text: jest.fn().mockResolvedValue(
        JSON.stringify({
          detail: "Participant already exists",
          code: "participant_exists",
          event: { code: "ABC", version: 4 },
          participant: { id: "participant-1", version: 2 },
        }),
      ),
    });

    await expect(
      createManagedParticipant(
        "ABC",
        {
          name: "Existing Person",
          email: "existing@example.com",
          idempotencyKey: "managed-key",
        },
        "tok",
      ),
    ).rejects.toMatchObject({
      message: "Participant already exists",
      status: 409,
      errorCode: "participant_exists",
      event: { code: "ABC", version: 4 },
      participant: { id: "participant-1", version: 2 },
      payload: expect.objectContaining({ code: "participant_exists" }),
    });
  });

  test("managed participant requests carry the phone and organizer-managed flag", async () => {
    global.fetch.mockResolvedValue(jsonResponse({ ok: true }));

    await createManagedParticipant(
      "ABC",
      {
        name: "Managed Person",
        email: "organizer@example.com",
        phone: "+1 (555) 010-0199",
        organizerManaged: true,
        idempotencyKey: "managed-key",
      },
      "tok",
    );

    expect(global.fetch).toHaveBeenCalledWith(
      "/events/participants/managed?code=ABC",
      expect.objectContaining({
        method: "POST",
        body: JSON.stringify({
          name: "Managed Person",
          email: "organizer@example.com",
          phone: "+1 (555) 010-0199",
          organizerManaged: true,
          idempotencyKey: "managed-key",
        }),
      }),
    );
  });
});
