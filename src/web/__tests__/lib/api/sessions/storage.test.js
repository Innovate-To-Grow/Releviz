/**
 * @jest-environment jsdom
 */

import {
  LEGACY_AUTH_SESSION_KEY,
  clearAuthSession,
  extractError,
  readAuthSession,
  writeAuthSession,
} from "@/lib/api/config";
import { resetSession } from "@/__tests__/lib/api/support/session";
import {
  jsonResponse,
  textResponse,
} from "@/__tests__/lib/api/support/responses";

describe("api config session helpers", () => {
  beforeEach(resetSession);

  test("keeps credentials in memory and removes legacy Web Storage values", () => {
    const listener = jest.fn();
    window.addEventListener("releviz-auth", listener);
    localStorage.setItem(LEGACY_AUTH_SESSION_KEY, "legacy-local-token");
    sessionStorage.setItem(LEGACY_AUTH_SESSION_KEY, "legacy-session-token");
    expect(readAuthSession()).toBeNull();
    writeAuthSession({ access: "a", refresh: "r", user: { id: "1" } });
    expect(readAuthSession()).toEqual({
      access: "a",
      accessExpiresAt: null,
      session: null,
      user: expect.objectContaining({ id: "1", memberUuid: "1" }),
      nextStep: null,
      requiresProfileCompletion: false,
    });
    expect(readAuthSession().refresh).toBeUndefined();
    expect(localStorage.getItem(LEGACY_AUTH_SESSION_KEY)).toBeNull();
    expect(sessionStorage.getItem(LEGACY_AUTH_SESSION_KEY)).toBeNull();
    clearAuthSession();
    expect(readAuthSession()).toBeNull();
    writeAuthSession({});
    expect(readAuthSession()).toEqual({
      access: null,
      accessExpiresAt: null,
      session: null,
      user: null,
      nextStep: null,
      requiresProfileCompletion: false,
    });
    writeAuthSession(null);
    expect(listener).toHaveBeenCalledTimes(4);
  });

  test("writeAuthSession stores nextStep and requiresProfileCompletion", () => {
    writeAuthSession({
      access: "a",
      user: { id: "u" },
      next_step: "complete_profile",
      requires_profile_completion: true,
    });
    const session = readAuthSession();
    expect(session.nextStep).toBe("complete_profile");
    expect(session.requiresProfileCompletion).toBe(true);
  });

  test("extractError handles common API error shapes and invalid JSON", async () => {
    await expect(
      extractError(jsonResponse({ error: "bad" }, { status: 400 })),
    ).resolves.toBe("bad");
    await expect(
      extractError(jsonResponse({ detail: "nope" }, { status: 400 })),
    ).resolves.toBe("nope");
    await expect(
      extractError(jsonResponse({ email: ["Required", "Invalid"] })),
    ).resolves.toBe("Required Invalid");
    await expect(
      extractError(jsonResponse({ email: "Required" })),
    ).resolves.toBe("Required");
    await expect(extractError(jsonResponse({}))).resolves.toBe(
      "Request failed",
    );
    await expect(
      extractError(textResponse("not json", { status: 418 })),
    ).resolves.toBe("HTTP 418");
  });
});
