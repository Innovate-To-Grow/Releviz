/**
 * @jest-environment jsdom
 */

import {
  previewDeliveryRetry,
  previewEventLifecycle,
  retryDeliveryRequest,
} from "@/lib/api/events";
import { resetBusiness } from "@/__tests__/lib/api/support/business";
import {
  jsonResponse,
  textResponse,
} from "@/__tests__/lib/api/support/responses";

describe("business API helpers", () => {
  beforeEach(resetBusiness);

  test("email previews ask the server to render without sending anything", async () => {
    const email = {
      from: "Releviz <noreply@releviz.com>",
      replyTo: "",
      to: "Ada Lovelace <ada@example.com>",
      subject: "Planning was canceled",
      html: "<!doctype html><p>Canceled</p>",
      text: "Canceled",
      attachments: [],
    };
    global.fetch
      .mockResolvedValueOnce(
        jsonResponse({
          cancellation: {
            recipientCount: 2,
            email,
            sample: { name: "Ada Lovelace", email: "ada@example.com" },
          },
        }),
      )
      .mockResolvedValueOnce(
        jsonResponse({ cancellation: { recipientCount: 0 } }),
      )
      .mockResolvedValueOnce(
        jsonResponse({ preview: true, retryable: 3, obsolete: 1, email }),
      )
      .mockResolvedValueOnce(jsonResponse({ id: "delivery 1" }));

    await expect(
      previewEventLifecycle("ABC 123", { status: "active" }, "tok"),
    ).resolves.toEqual({
      cancellation: {
        recipientCount: 2,
        email,
        sample: { name: "Ada Lovelace", email: "ada@example.com" },
      },
    });
    expect(global.fetch).toHaveBeenLastCalledWith(
      "/events/lifecycle/preview?code=ABC%20123",
      expect.objectContaining({
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: "Bearer tok",
        },
        body: JSON.stringify({ status: "active" }),
      }),
    );

    // Reopening past the old deadline asks with the deadline cleared, the
    // same way the lifecycle change itself does.
    await previewEventLifecycle(
      "ABC",
      { status: "active", responseDeadline: null },
      "tok",
    );
    expect(global.fetch).toHaveBeenLastCalledWith(
      "/events/lifecycle/preview?code=ABC",
      expect.objectContaining({
        body: JSON.stringify({ status: "active", responseDeadline: null }),
      }),
    );

    await expect(previewDeliveryRetry("delivery 1", "tok")).resolves.toEqual({
      preview: true,
      retryable: 3,
      obsolete: 1,
      email,
    });
    // A read of its own URL, never a POST to the retry: a server without the
    // preview answers 404 instead of sending the failed emails again.
    expect(global.fetch).toHaveBeenLastCalledWith(
      "/events/delivery-requests/delivery%201/retry-preview",
      { headers: { Authorization: "Bearer tok" }, credentials: "include" },
    );

    // The real retry is unchanged: an empty body, no preview flag.
    await retryDeliveryRequest("delivery 1", "tok");
    expect(global.fetch).toHaveBeenLastCalledWith(
      "/events/delivery-requests/delivery%201",
      expect.objectContaining({ method: "POST", body: "{}" }),
    );
  });

  test("email preview refusals keep the server wording and status", async () => {
    global.fetch
      .mockResolvedValueOnce(
        jsonResponse(
          {
            error: "Only a finalized or closed event can be reopened.",
            event: { code: "ABC", status: "active" },
          },
          { status: 409 },
        ),
      )
      .mockResolvedValueOnce(textResponse("gateway", { status: 502 }))
      .mockResolvedValueOnce(
        jsonResponse({ error: "Delivery request not found." }, { status: 404 }),
      );

    await expect(
      previewEventLifecycle("ABC", { status: "active" }, "tok"),
    ).rejects.toMatchObject({
      message: "Only a finalized or closed event can be reopened.",
      status: 409,
      event: { code: "ABC", status: "active" },
    });
    await expect(
      previewEventLifecycle("ABC", { status: "active" }, "tok"),
    ).rejects.toMatchObject({ message: "HTTP 502", status: 502 });
    await expect(previewDeliveryRetry("missing", "tok")).rejects.toThrow(
      "Delivery request not found.",
    );
  });
});
