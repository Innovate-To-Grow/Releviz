/**
 * @jest-environment jsdom
 */

import { readAuthSession, writeAuthSession } from "@/lib/api/config";
import {
  fetchProfile,
  loginWithPassword,
  requestLoginCode,
  startRegistration,
  updateProfileApi,
  verifyLoginCode,
} from "@/lib/api/auth";
import { resetAuth } from "@/__tests__/lib/api/support/auth";
import {
  passwordKeyResponse,
  jsonResponse,
} from "@/__tests__/lib/api/support/responses";

describe("auth API helpers", () => {
  beforeEach(resetAuth);

  test("auth helpers throw extracted errors and update profile sessions", async () => {
    writeAuthSession({ access: "a", user: { id: "old" } });
    global.fetch
      .mockResolvedValueOnce(passwordKeyResponse())
      .mockResolvedValueOnce(jsonResponse({ detail: "bad" }, { status: 400 }))
      .mockResolvedValueOnce(
        jsonResponse({ error: "code bad" }, { status: 400 }),
      )
      .mockResolvedValueOnce(
        jsonResponse({ detail: "verify bad" }, { status: 400 }),
      )
      .mockResolvedValueOnce(passwordKeyResponse())
      .mockResolvedValueOnce(jsonResponse({ error: "no" }, { status: 400 }))
      .mockResolvedValueOnce(
        jsonResponse({
          member_uuid: "new",
          email: "new@example.com",
          first_name: "New",
          last_name: "Member",
          email_verified: true,
        }),
      )
      .mockResolvedValueOnce(
        jsonResponse({ detail: "profile bad" }, { status: 400 }),
      )
      .mockResolvedValueOnce(
        jsonResponse({
          member_uuid: "updated",
          email: "new@example.com",
          first_name: "Ada",
          last_name: "Member",
          email_verified: true,
        }),
      )
      .mockResolvedValueOnce(
        jsonResponse({ detail: "update bad" }, { status: 400 }),
      );

    await expect(
      loginWithPassword({ email: "x", password: "bad" }),
    ).rejects.toThrow("bad");
    await expect(requestLoginCode({ email: "x" })).rejects.toThrow("code bad");
    await expect(
      verifyLoginCode({ email: "x", code: "000000" }),
    ).rejects.toThrow("verify bad");
    await expect(startRegistration({})).rejects.toThrow("no");
    await expect(fetchProfile()).resolves.toEqual(
      expect.objectContaining({
        id: "new",
        firstName: "New",
        lastName: "Member",
        displayName: "New Member",
        emailVerified: true,
      }),
    );
    expect(readAuthSession()).toEqual(
      expect.objectContaining({
        nextStep: "account",
        requiresProfileCompletion: false,
      }),
    );
    await expect(fetchProfile()).rejects.toThrow("profile bad");
    await expect(updateProfileApi({ first_name: "Ada" })).resolves.toEqual(
      expect.objectContaining({ id: "updated", firstName: "Ada" }),
    );
    expect(readAuthSession().user.id).toBe("updated");
    expect(global.fetch).toHaveBeenNthCalledWith(
      9,
      "/authn/profile/",
      expect.objectContaining({ method: "PATCH" }),
    );
    await expect(updateProfileApi({ first_name: "Ada" })).rejects.toThrow(
      "update bad",
    );
  });
});
