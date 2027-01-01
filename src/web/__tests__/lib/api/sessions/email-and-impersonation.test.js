/**
 * @jest-environment jsdom
 */

import { readAuthSession } from "@/lib/api/config";
import {
  impersonateLogin,
  requestUnifiedEmailAuthCode,
  verifyUnifiedEmailAuthCode,
} from "@/lib/api/auth";
import { resetAuth } from "@/__tests__/lib/api/support/auth";
import { jsonResponse } from "@/__tests__/lib/api/support/responses";

describe("auth API helpers", () => {
  beforeEach(resetAuth);

  test("unified email auth request and verify dispatch correctly", async () => {
    global.fetch
      .mockResolvedValueOnce(
        jsonResponse({ message: "Check your email" }, { status: 202 }),
      )
      .mockResolvedValueOnce(
        jsonResponse({
          access: "a",
          user: { id: "u" },
          next_step: "account",
          requires_profile_completion: false,
        }),
      );

    await expect(
      requestUnifiedEmailAuthCode({ email: "a@b.com" }),
    ).resolves.toEqual({ message: "Check your email" });
    await expect(
      verifyUnifiedEmailAuthCode({ email: "a@b.com", code: "123456" }),
    ).resolves.toEqual({
      access: "a",
      user: { id: "u" },
      next_step: "account",
      requires_profile_completion: false,
    });
    expect(readAuthSession().access).toBe("a");

    // Verify source and event fields are forwarded
    global.fetch.mockResolvedValueOnce(
      jsonResponse({ message: "Check your email" }, { status: 202 }),
    );
    await requestUnifiedEmailAuthCode({
      email: "a@b.com",
      source: "event_registration",
      event: "my-event",
      next: "/event?code=my-event",
    });
    expect(global.fetch).toHaveBeenCalledWith(
      "/authn/email-auth/request-code/",
      expect.objectContaining({
        body: JSON.stringify({
          email: "a@b.com",
          source: "event_registration",
          event: "my-event",
          next: "/event?code=my-event",
        }),
      }),
    );
  });

  test("impersonateLogin exchanges the admin token for a session", async () => {
    const authBody = {
      access: "impersonated",
      user: { id: "member" },
      next_step: "account",
      requires_profile_completion: false,
      message: "Signed in",
    };
    global.fetch.mockResolvedValueOnce(jsonResponse(authBody));

    await expect(impersonateLogin({ token: "abc123" })).resolves.toEqual(
      authBody,
    );
    expect(global.fetch).toHaveBeenCalledTimes(1);
    expect(global.fetch).toHaveBeenCalledWith(
      "/authn/impersonate-login/",
      expect.objectContaining({
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token: "abc123" }),
        credentials: "include",
      }),
    );
    expect(readAuthSession()).toEqual(
      expect.objectContaining({
        access: "impersonated",
        user: expect.objectContaining({ id: "member" }),
        nextStep: "account",
        requiresProfileCompletion: false,
      }),
    );
  });

  test("impersonateLogin rejects with the backend detail and leaves no session", async () => {
    global.fetch.mockResolvedValueOnce(
      jsonResponse({ detail: "Invalid impersonation link." }, { status: 400 }),
    );

    await expect(impersonateLogin({ token: "stale" })).rejects.toThrow(
      "Invalid impersonation link.",
    );
    expect(readAuthSession()).toBeNull();
  });
});
