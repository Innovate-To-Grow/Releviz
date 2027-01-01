/**
 * @jest-environment jsdom
 */

import { resetAuth } from "@/__tests__/lib/api/support/auth";
import {
  jsonResponse,
  passwordKeyResponse,
  textResponse,
} from "@/__tests__/lib/api/support/responses";
import {
  verifyRegistration,
  requestUnifiedEmailAuthCode,
  requestLoginCode,
} from "@/lib/api/auth";
beforeEach(resetAuth);

describe("auth API helpers", () => {
  test("verify registration sends only email and code by default", async () => {
    global.fetch.mockResolvedValueOnce(
      jsonResponse({ access: "verified", user: { id: "member" } }),
    );

    await verifyRegistration({ email: "a@b.com", code: "123456" });

    expect(global.fetch).toHaveBeenCalledTimes(1);
    expect(global.fetch).toHaveBeenCalledWith(
      "/authn/register/verify-code/",
      expect.objectContaining({
        method: "POST",
        credentials: "include",
        body: JSON.stringify({ email: "a@b.com", code: "123456" }),
      }),
    );
  });

  test("verify registration sends a temporary upgrade's details with the code", async () => {
    global.fetch
      .mockResolvedValueOnce(passwordKeyResponse())
      .mockResolvedValueOnce(
        jsonResponse({ access: "verified", user: { id: "member" } }),
      );

    await verifyRegistration({
      email: "temporary@example.com",
      code: "123456",
      registration: {
        password: "password123",
        password_confirm: "password123",
        first_name: "Taylor",
        last_name: "Temp",
      },
    });

    expect(global.fetch).toHaveBeenNthCalledWith(
      2,
      "/authn/register/verify-code/",
      expect.objectContaining({
        method: "POST",
        credentials: "include",
        body: JSON.stringify({
          email: "temporary@example.com",
          code: "123456",
          password: "password123",
          password_confirm: "password123",
          first_name: "Taylor",
          last_name: "Temp",
        }),
      }),
    );
  });

  test.each([
    [{ "Retry-After": "125" }, { retry_after: 60 }, 125],
    [{}, { retry_after: 75 }, 75],
    [{ "Retry-After": "not a delay" }, { retry_after: 75 }, 75],
    [{ "Retry-After": "-10" }, { retry_after: -1 }, undefined],
    [{}, {}, undefined],
    [{}, { retry_after: null }, undefined],
    [{}, { retry_after: "" }, undefined],
  ])(
    "preserves request status and validated retry timing (%j)",
    async (headers, payload, delay) => {
      fetch.mockResolvedValueOnce(
        jsonResponse(
          { detail: "Please wait.", ...payload },
          { status: 429, headers },
        ),
      );
      await expect(
        requestUnifiedEmailAuthCode({ email: "a@b.com" }),
      ).rejects.toMatchObject({
        status: 429,
        message: "Please wait.",
        retryAfterSeconds: delay,
      });
    },
  );

  test("reads Retry-After dates and retains status when the response is not JSON", async () => {
    jest.spyOn(Date, "now").mockReturnValue(Date.parse("2026-09-28T12:00:00Z"));
    fetch.mockResolvedValueOnce(
      jsonResponse(
        { error: "Please wait." },
        {
          status: 429,
          headers: { "Retry-After": "Mon, 28 Sep 2026 12:02:00 GMT" },
        },
      ),
    );
    await expect(requestLoginCode({ email: "a@b.com" })).rejects.toMatchObject({
      status: 429,
      retryAfterSeconds: 120,
    });
    fetch.mockResolvedValueOnce({
      ...textResponse("proxy unavailable", { status: 503 }),
      headers: { get: () => "30" },
    });
    await expect(
      requestUnifiedEmailAuthCode({ email: "a@b.com" }),
    ).rejects.toMatchObject({
      status: 503,
      message: "HTTP 503",
      retryAfterSeconds: 30,
    });
    jest.restoreAllMocks();
  });
});
