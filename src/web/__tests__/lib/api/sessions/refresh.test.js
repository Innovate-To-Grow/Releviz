/**
 * @jest-environment jsdom
 */

import {
  apiFetch,
  getAccessToken,
  readAuthSession,
  refreshAuthSession,
  writeAuthSession,
} from "@/lib/api/config";
import { resetSession } from "@/__tests__/lib/api/support/session";
import {
  textResponse,
  jsonResponse,
} from "@/__tests__/lib/api/support/responses";

describe("api config session helpers", () => {
  beforeEach(resetSession);

  test("apiFetch sends bearer token and refreshes once after 401", async () => {
    writeAuthSession({ access: "old", user: { id: "1" } });
    global.fetch
      .mockResolvedValueOnce(textResponse("no", { status: 401 }))
      .mockResolvedValueOnce(jsonResponse({ access: "new" }))
      .mockResolvedValueOnce(jsonResponse({ ok: true }));

    const res = await apiFetch("/things", { headers: { "X-Test": "1" } });

    expect(res.status).toBe(200);
    expect(global.fetch).toHaveBeenNthCalledWith(
      1,
      "/things",
      expect.objectContaining({
        credentials: "include",
        headers: { "X-Test": "1", Authorization: "Bearer old" },
      }),
    );
    expect(global.fetch).toHaveBeenNthCalledWith(
      3,
      "/things",
      expect.objectContaining({
        headers: { "X-Test": "1", Authorization: "Bearer new" },
      }),
    );
    expect(readAuthSession().access).toBe("new");
  });

  test("refresh is cookie-backed, single-flight, and clears failed sessions", async () => {
    writeAuthSession({ access: "old" });
    global.fetch.mockResolvedValueOnce(textResponse("no", { status: 401 }));
    const skipped = await apiFetch("/things", { skipAuthRefresh: true });
    expect(skipped.status).toBe(401);

    let resolveRefresh;
    global.fetch.mockReturnValueOnce(
      new Promise((resolve) => {
        resolveRefresh = resolve;
      }),
    );
    const firstRefresh = refreshAuthSession();
    const secondRefresh = refreshAuthSession();
    resolveRefresh(jsonResponse({ access: "shared", user: { id: "1" } }));
    await expect(firstRefresh).resolves.toEqual(
      expect.objectContaining({ access: "shared" }),
    );
    await expect(secondRefresh).resolves.toEqual(
      expect.objectContaining({ access: "shared" }),
    );
    expect(global.fetch).toHaveBeenCalledTimes(2);
    expect(global.fetch).toHaveBeenLastCalledWith(
      "/authn/refresh/",
      expect.objectContaining({
        body: "{}",
        credentials: "include",
      }),
    );

    writeAuthSession({ access: "old" });
    global.fetch
      .mockResolvedValueOnce(textResponse("no", { status: 401 }))
      .mockResolvedValueOnce(textResponse("bad", { status: 401 }));
    const failed = await apiFetch("/things");
    expect(failed.status).toBe(401);
    expect(readAuthSession()).toBeNull();

    global.fetch
      .mockResolvedValueOnce(textResponse("no cookie", { status: 401 }))
      .mockResolvedValueOnce(
        textResponse("still unauthorized", { status: 401 }),
      );
    const noRefresh = await apiFetch("/things");
    expect(noRefresh.status).toBe(401);

    writeAuthSession({
      access: "expired",
      accessExpiresAt: "2000-01-01T00:00:00.000Z",
    });
    global.fetch
      .mockResolvedValueOnce(jsonResponse({ access: "fresh" }))
      .mockResolvedValueOnce(jsonResponse({ ok: true }));
    await expect(getAccessToken()).resolves.toBe("fresh");
    const explicit = await apiFetch("/explicit", {}, "provided");
    expect(explicit.status).toBe(200);

    writeAuthSession({ access: "old-again" });
    global.fetch
      .mockResolvedValueOnce(textResponse("expired", { status: 401 }))
      .mockResolvedValueOnce(jsonResponse({ access: "new-again" }))
      .mockResolvedValueOnce(jsonResponse({ ok: true }));
    await expect(apiFetch("/no-headers")).resolves.toEqual(
      expect.objectContaining({ status: 200 }),
    );
  });
});
