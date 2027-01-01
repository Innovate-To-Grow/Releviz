/**
 * @jest-environment jsdom
 */

import { readAuthSession } from "@/lib/api/config";
import {
  loginWithPassword,
  requestLoginCode,
  startRegistration,
  startTemporaryUpgradeRegistration,
  verifyLoginCode,
  verifyRegistration,
} from "@/lib/api/auth";
import { resetAuth } from "@/__tests__/lib/api/support/auth";
import {
  passwordKeyResponse,
  jsonResponse,
} from "@/__tests__/lib/api/support/responses";

describe("auth API helpers", () => {
  beforeEach(resetAuth);

  test("login and verify write sessions; registration returns JSON", async () => {
    const authBody = { access: "a", user: { id: "u" } };
    global.fetch
      .mockResolvedValueOnce(passwordKeyResponse())
      .mockResolvedValueOnce(jsonResponse(authBody))
      .mockResolvedValueOnce(
        jsonResponse({ message: "code sent" }, { status: 202 }),
      )
      .mockResolvedValueOnce(jsonResponse(authBody))
      .mockResolvedValueOnce(passwordKeyResponse())
      .mockResolvedValueOnce(
        jsonResponse({ message: "started" }, { status: 202 }),
      )
      .mockResolvedValueOnce(jsonResponse(authBody))
      .mockResolvedValueOnce(passwordKeyResponse())
      .mockResolvedValueOnce(jsonResponse({ message: "ok" }));

    await expect(
      loginWithPassword({ email: "a@b.com", password: "pw" }),
    ).resolves.toEqual(authBody);
    expect(readAuthSession().access).toBe("a");
    await expect(requestLoginCode({ email: "a@b.com" })).resolves.toEqual({
      message: "code sent",
    });
    await expect(
      verifyLoginCode({ email: "a@b.com", code: "123456" }),
    ).resolves.toEqual(authBody);
    await expect(startRegistration({ email: "a@b.com" })).resolves.toEqual({
      message: "started",
    });
    await expect(
      verifyRegistration({ email: "a@b.com", code: "123456" }),
    ).resolves.toEqual(authBody);

    await expect(
      loginWithPassword({ email: "a@b.com", password: "pw" }),
    ).resolves.toEqual({
      message: "ok",
    });
  });

  test("starts a temporary upgrade registration without a client email", async () => {
    global.fetch
      .mockResolvedValueOnce(passwordKeyResponse())
      .mockResolvedValueOnce(
        jsonResponse({ message: "started" }, { status: 202 }),
      );

    await expect(
      startTemporaryUpgradeRegistration("A B", {
        first_name: "Taylor",
        password: "password123",
        password_confirm: "password123",
      }),
    ).resolves.toEqual({ message: "started" });

    expect(global.fetch).toHaveBeenNthCalledWith(
      2,
      "/events/temp-access/upgrade-registration?code=A%20B",
      expect.objectContaining({
        method: "POST",
        credentials: "include",
        body: JSON.stringify({
          first_name: "Taylor",
          password: "password123",
          password_confirm: "password123",
        }),
      }),
    );
    expect(JSON.parse(global.fetch.mock.calls[1][1].body)).not.toHaveProperty(
      "email",
    );
  });
});
