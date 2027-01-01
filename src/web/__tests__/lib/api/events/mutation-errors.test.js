/**
 * @jest-environment jsdom
 */

import { updateEvent } from "@/lib/api/events";
import { resetBusiness } from "@/__tests__/lib/api/support/business";
import {
  jsonResponse,
  textResponse,
} from "@/__tests__/lib/api/support/responses";

describe("business API helpers", () => {
  beforeEach(resetBusiness);

  test("event mutation errors carry reset metadata and fall back on unreadable bodies", async () => {
    global.fetch
      .mockResolvedValueOnce(
        jsonResponse(
          {
            detail: "Responses must be reset",
            event: { code: "ABC", version: 9 },
            requiresResponseReset: true,
            participantCount: 12,
            retryable: true,
          },
          { status: 409 },
        ),
      )
      .mockResolvedValueOnce(jsonResponse({}, { status: 400 }))
      .mockResolvedValueOnce(textResponse("gateway", { status: 502 }));
    await expect(
      updateEvent("ABC", { name: "x" }, "tok"),
    ).rejects.toMatchObject({
      message: "Responses must be reset",
      status: 409,
      event: { code: "ABC", version: 9 },
      requiresResponseReset: true,
      participantCount: 12,
      retryable: true,
    });
    await expect(
      updateEvent("ABC", { name: "x" }, "tok"),
    ).rejects.toMatchObject({
      message: "Request failed",
      status: 400,
      event: null,
      requiresResponseReset: false,
      participantCount: 0,
      retryable: false,
    });
    await expect(
      updateEvent("ABC", { name: "x" }, "tok"),
    ).rejects.toMatchObject({
      message: "HTTP 502",
      status: 502,
    });
  });
});
