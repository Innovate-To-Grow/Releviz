/**
 * @jest-environment jsdom
 */

import { writeAuthSession } from "@/lib/api/config";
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

  test("account lifecycle helpers surface backend errors", async () => {
    global.fetch
      .mockResolvedValueOnce(
        jsonResponse({ detail: "request failed" }, { status: 400 }),
      )
      .mockResolvedValueOnce(passwordKeyResponse())
      .mockResolvedValueOnce(
        jsonResponse({ detail: "reset failed" }, { status: 400 }),
      )
      .mockResolvedValueOnce(passwordKeyResponse())
      .mockResolvedValueOnce(
        jsonResponse({ detail: "change failed" }, { status: 400 }),
      )
      .mockResolvedValueOnce(passwordKeyResponse())
      .mockResolvedValueOnce(
        jsonResponse({ detail: "delete failed" }, { status: 400 }),
      );

    await expect(requestPasswordResetCode({ email: "x" })).rejects.toThrow(
      "request failed",
    );
    await expect(
      confirmPasswordReset({
        email: "x",
        code: "0",
        password: "password456",
        passwordConfirm: "password456",
      }),
    ).rejects.toThrow("reset failed");
    writeAuthSession({ access: "a" });
    await expect(
      changePasswordApi({
        currentPassword: "old",
        newPassword: "password456",
        newPasswordConfirm: "password456",
      }),
    ).rejects.toThrow("change failed");
    await expect(
      deleteAccountApi({ password: "old", confirmation: "DELETE" }),
    ).rejects.toThrow("delete failed");
  });
});
