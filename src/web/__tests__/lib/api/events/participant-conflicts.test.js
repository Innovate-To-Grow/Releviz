/**
 * @jest-environment jsdom
 */

import { updateParticipant } from "@/lib/api/participants";
import { resetBusiness } from "@/__tests__/lib/api/support/business";
import {
  jsonResponse,
  textResponse,
} from "@/__tests__/lib/api/support/responses";

describe("business API helpers", () => {
  beforeEach(resetBusiness);

  test("participant updates expose conflicts and safe error fallbacks", async () => {
    global.fetch
      .mockResolvedValueOnce(
        jsonResponse(
          {
            error: "Response version conflict",
            errorCode: "organizer_edit_full_account",
            participant: { id: "participant-1", version: 4 },
          },
          { status: 409 },
        ),
      )
      .mockResolvedValueOnce(
        jsonResponse({ detail: "Responses are locked" }, { status: 423 }),
      )
      .mockResolvedValueOnce(jsonResponse({}, { status: 400 }))
      .mockResolvedValueOnce(textResponse("gateway", { status: 502 }));

    await expect(
      updateParticipant("ABC", "participant-1", {}, "tok"),
    ).rejects.toMatchObject({
      message: "Response version conflict",
      status: 409,
      errorCode: "organizer_edit_full_account",
      participant: { id: "participant-1", version: 4 },
    });
    await expect(
      updateParticipant("ABC", "participant-1", {}, "tok"),
    ).rejects.toMatchObject({
      message: "Responses are locked",
      status: 423,
      errorCode: null,
      participant: null,
    });
    await expect(
      updateParticipant("ABC", "participant-1", {}, "tok"),
    ).rejects.toMatchObject({
      message: "Request failed",
      status: 400,
      errorCode: null,
      participant: null,
    });
    await expect(
      updateParticipant("ABC", "participant-1", {}, "tok"),
    ).rejects.toMatchObject({
      message: "HTTP 502",
      status: 502,
      errorCode: null,
      participant: null,
    });
  });

  test("participant updates pass the owned-response refusal through", async () => {
    global.fetch.mockResolvedValueOnce(
      jsonResponse(
        {
          error:
            "This participant now manages their own response, so the organizer can no longer change it.",
          errorCode: "organizer_edit_participant_owned",
          participant: {
            id: "participant-1",
            canOrganizerEditAvailability: false,
          },
        },
        { status: 403 },
      ),
    );

    await expect(
      updateParticipant("ABC", "participant-1", {}, "tok"),
    ).rejects.toMatchObject({
      status: 403,
      errorCode: "organizer_edit_participant_owned",
      participant: {
        id: "participant-1",
        canOrganizerEditAvailability: false,
      },
    });
  });
});
