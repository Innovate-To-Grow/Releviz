/**
 * @jest-environment jsdom
 */

import { readAuthSession, writeAuthSession } from "@/lib/api/config";
import { fetchAuthSession, logoutApi } from "@/lib/api/auth";
import { resetAuth } from "@/__tests__/lib/api/support/auth";
import {
  textResponse,
  jsonResponse,
} from "@/__tests__/lib/api/support/responses";

describe("auth API helpers", () => {
  beforeEach(resetAuth);

  test("logout clears memory only after the server confirms revocation", async () => {
    writeAuthSession({ access: "a" });
    global.fetch.mockResolvedValueOnce(textResponse("", { status: 500 }));
    await expect(logoutApi()).rejects.toThrow("HTTP 500");
    expect(readAuthSession()).toEqual(expect.objectContaining({ access: "a" }));

    writeAuthSession({ access: "a" });
    global.fetch.mockRejectedValueOnce(new Error("network"));
    await expect(logoutApi()).rejects.toThrow("network");
    expect(readAuthSession()).toEqual(expect.objectContaining({ access: "a" }));

    global.fetch.mockResolvedValueOnce(jsonResponse({ message: "ok" }));
    await logoutApi();
    expect(readAuthSession()).toBeNull();
    expect(global.fetch).toHaveBeenCalledTimes(3);
    expect(global.fetch).toHaveBeenLastCalledWith(
      "/authn/logout/",
      expect.objectContaining({ body: "{}", credentials: "include" }),
    );
  });

  test("fetchAuthSession checks liveness without writing the session store", async () => {
    writeAuthSession({ access: "tok", user: { id: "u" } });
    const before = readAuthSession();
    global.fetch.mockResolvedValueOnce(
      jsonResponse({ user: { member_uuid: "u" }, next_step: "account" }),
    );

    await expect(fetchAuthSession()).resolves.toEqual({
      user: { member_uuid: "u" },
      next_step: "account",
    });
    expect(global.fetch).toHaveBeenCalledTimes(1);
    expect(global.fetch).toHaveBeenCalledWith(
      "/authn/session/",
      expect.objectContaining({
        credentials: "include",
        headers: { Authorization: "Bearer tok" },
      }),
    );
    expect(readAuthSession()).toBe(before);
  });

  test("fetchAuthSession rejects with the status once a refresh also fails", async () => {
    writeAuthSession({ access: "tok", user: { id: "u" } });
    global.fetch
      .mockResolvedValueOnce(
        jsonResponse(
          {
            detail: "This session has been signed out.",
            code: "session_revoked",
          },
          { status: 401 },
        ),
      )
      .mockResolvedValueOnce(textResponse("revoked", { status: 401 }));

    await expect(fetchAuthSession()).rejects.toMatchObject({
      message: "This session has been signed out.",
      status: 401,
    });
    expect(global.fetch).toHaveBeenCalledTimes(2);
    expect(global.fetch).toHaveBeenNthCalledWith(
      2,
      "/authn/refresh/",
      expect.objectContaining({ method: "POST", credentials: "include" }),
    );
    expect(readAuthSession()).toBeNull();
  });
});
