/**
 * @jest-environment jsdom
 */

import { readAuthSession, writeAuthSession } from "@/lib/api/config";
import {
  changePasswordApi,
  confirmPasswordReset,
  deleteAccountApi,
  requestPasswordResetCode,
} from "@/lib/api/auth";
import { resetAuth } from "@/__tests__/lib/api/support/auth";
import {
  jsonResponse,
  passwordKeyResponse,
} from "@/__tests__/lib/api/support/responses";

describe("auth API helpers", () => {
  beforeEach(resetAuth);

  test("resets, changes, and deletes accounts while clearing local auth state", async () => {
    global.fetch
      .mockResolvedValueOnce(
        jsonResponse({ message: "code sent" }, { status: 202 }),
      )
      .mockResolvedValueOnce(
        jsonResponse({ verification_token: "reset-token" }),
      )
      .mockResolvedValueOnce(passwordKeyResponse())
      .mockResolvedValueOnce(jsonResponse({ message: "reset" }))
      .mockResolvedValueOnce(passwordKeyResponse())
      .mockResolvedValueOnce(jsonResponse({ message: "changed" }))
      .mockResolvedValueOnce(
        jsonResponse({ verification_token: "delete-token" }),
      )
      .mockResolvedValueOnce(jsonResponse({ message: "deleted" }));

    await expect(
      requestPasswordResetCode({ email: "ada@example.com" }),
    ).resolves.toEqual({
      message: "code sent",
    });
    writeAuthSession({ access: "before-reset" });
    await expect(
      confirmPasswordReset({
        email: "ada@example.com",
        code: "123456",
        password: "password456",
        passwordConfirm: "password456",
      }),
    ).resolves.toEqual({ message: "reset" });
    expect(readAuthSession()).toBeNull();

    writeAuthSession({ access: "before-change" });
    await expect(
      changePasswordApi({
        currentPassword: "password456",
        newPassword: "password789",
        newPasswordConfirm: "password789",
      }),
    ).resolves.toEqual({ message: "changed" });
    expect(readAuthSession()).toBeNull();

    writeAuthSession({ access: "before-delete" });
    await expect(deleteAccountApi({ code: "654321" })).resolves.toEqual({
      message: "deleted",
    });
    expect(readAuthSession()).toBeNull();

    expect(global.fetch).toHaveBeenNthCalledWith(
      1,
      "/authn/password-reset/request-code/",
      expect.objectContaining({
        body: JSON.stringify({ email: "ada@example.com" }),
        credentials: "include",
      }),
    );
    // Resetting exchanges the emailed code for a verification token first.
    expect(global.fetch).toHaveBeenNthCalledWith(
      2,
      "/authn/password-reset/verify-code/",
      expect.objectContaining({
        body: JSON.stringify({ email: "ada@example.com", code: "123456" }),
      }),
    );
    expect(global.fetch).toHaveBeenNthCalledWith(
      3,
      "/authn/public-key/",
      expect.objectContaining({ credentials: "include" }),
    );
    expect(global.fetch).toHaveBeenNthCalledWith(
      4,
      "/authn/password-reset/confirm/",
      expect.objectContaining({
        body: JSON.stringify({
          email: "ada@example.com",
          verification_token: "reset-token",
          new_password: "password456",
          new_password_confirm: "password456",
        }),
      }),
    );
    expect(global.fetch).toHaveBeenNthCalledWith(
      5,
      "/authn/public-key/",
      expect.objectContaining({ credentials: "include" }),
    );
    expect(global.fetch).toHaveBeenNthCalledWith(
      6,
      "/authn/change-password/",
      expect.objectContaining({
        body: JSON.stringify({
          current_password: "password456",
          new_password: "password789",
          new_password_confirm: "password789",
        }),
      }),
    );
    // Deleting is code-confirmed, so no password is encrypted for it.
    expect(global.fetch).toHaveBeenNthCalledWith(
      7,
      "/authn/delete-account/verify-code/",
      expect.objectContaining({
        body: JSON.stringify({ code: "654321" }),
      }),
    );
    expect(global.fetch).toHaveBeenNthCalledWith(
      8,
      "/authn/delete-account/confirm/",
      expect.objectContaining({
        body: JSON.stringify({ verification_token: "delete-token" }),
      }),
    );
  });
});
