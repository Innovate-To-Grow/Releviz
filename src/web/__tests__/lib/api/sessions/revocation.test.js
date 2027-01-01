/**
 * @jest-environment jsdom
 */

import { readAuthSession, writeAuthSession } from "@/lib/api/config";
import { fetchAuthSessions, revokeAuthSessions } from "@/lib/api/auth";
import { resetAuth } from "@/__tests__/lib/api/support/auth";
import { jsonResponse } from "@/__tests__/lib/api/support/responses";

describe("auth API helpers", () => {
  beforeEach(resetAuth);

  test("lists sessions and revokes one or every device", async () => {
    writeAuthSession({ access: "a", user: { id: "u" } });
    global.fetch
      .mockResolvedValueOnce(jsonResponse({ sessions: [{ id: "s1" }] }))
      .mockResolvedValueOnce(
        jsonResponse({ revoked: 1, currentRevoked: false }),
      )
      .mockResolvedValueOnce(
        jsonResponse({ detail: "list failed" }, { status: 500 }),
      )
      .mockResolvedValueOnce(
        jsonResponse({ detail: "revoke failed" }, { status: 500 }),
      )
      .mockResolvedValueOnce(jsonResponse({}))
      .mockResolvedValueOnce(
        jsonResponse({ revoked: 2, currentRevoked: true }),
      );

    await expect(fetchAuthSessions()).resolves.toEqual([{ id: "s1" }]);
    await expect(revokeAuthSessions({ sessionId: "s1" })).resolves.toEqual({
      revoked: 1,
      currentRevoked: false,
    });
    await expect(fetchAuthSessions()).rejects.toThrow("list failed");
    await expect(revokeAuthSessions({ sessionId: "bad" })).rejects.toThrow(
      "revoke failed",
    );
    await expect(fetchAuthSessions()).resolves.toEqual([]);
    await expect(revokeAuthSessions({ all: true })).resolves.toEqual({
      revoked: 2,
      currentRevoked: true,
    });
    expect(readAuthSession()).toBeNull();
    expect(global.fetch).toHaveBeenNthCalledWith(
      2,
      "/authn/sessions/",
      expect.objectContaining({
        body: JSON.stringify({ sessionId: "s1" }),
        method: "DELETE",
      }),
    );
    expect(global.fetch).toHaveBeenNthCalledWith(
      6,
      "/authn/sessions/",
      expect.objectContaining({
        body: JSON.stringify({ all: true }),
        method: "DELETE",
      }),
    );
  });
});
