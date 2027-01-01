/**
 * @jest-environment jsdom
 */

import {
  deleteEvent,
  downloadFinalCalendar,
  duplicateEvent,
  updateEvent,
} from "@/lib/api/events";
import { resetBusiness } from "@/__tests__/lib/api/support/business";
import {
  jsonResponse,
  textResponse,
} from "@/__tests__/lib/api/support/responses";

describe("business API helpers", () => {
  beforeEach(resetBusiness);

  test("downloads the authenticated final calendar with the server filename", async () => {
    const blob = new Blob(["BEGIN:VCALENDAR"]);
    global.fetch.mockResolvedValue({
      ok: true,
      status: 200,
      headers: {
        get: jest.fn().mockReturnValue('attachment; filename="planning.ics"'),
      },
      blob: jest.fn().mockResolvedValue(blob),
    });

    await expect(downloadFinalCalendar("ABC 123", "tok")).resolves.toEqual({
      blob,
      filename: "planning.ics",
    });
    expect(global.fetch).toHaveBeenCalledWith(
      "/events/finalization/calendar?code=ABC%20123",
      expect.objectContaining({ headers: { Authorization: "Bearer tok" } }),
    );
  });

  test("event mutations expose structured conflicts and HTTP fallbacks", async () => {
    global.fetch
      .mockResolvedValueOnce(
        jsonResponse(
          {
            error: "Responses would be reset",
            event: { code: "ABC", version: 4 },
            requiresResponseReset: true,
            participantCount: 3,
            retryable: true,
          },
          { status: 409 },
        ),
      )
      .mockResolvedValueOnce(
        jsonResponse({ detail: "Duplicate conflict" }, { status: 409 }),
      )
      .mockResolvedValueOnce(jsonResponse({}, { status: 400 }))
      .mockResolvedValueOnce(textResponse("gateway", { status: 502 }));

    await expect(updateEvent("ABC", {}, "tok")).rejects.toMatchObject({
      message: "Responses would be reset",
      status: 409,
      event: { code: "ABC", version: 4 },
      requiresResponseReset: true,
      participantCount: 3,
      retryable: true,
    });
    await expect(duplicateEvent("ABC", {}, "tok")).rejects.toMatchObject({
      message: "Duplicate conflict",
      status: 409,
      event: null,
      requiresResponseReset: false,
      participantCount: 0,
      retryable: false,
    });
    await expect(deleteEvent("ABC", {}, "tok")).rejects.toThrow(
      "Request failed",
    );
    await expect(deleteEvent("ABC", {}, "tok")).rejects.toMatchObject({
      message: "HTTP 502",
      status: 502,
    });
  });
});
