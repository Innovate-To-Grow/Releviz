/**
 * @jest-environment jsdom
 */

import "@/__tests__/components/auth/session/session-mocks";

import "@testing-library/jest-dom";

import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { AuthProvider } from "@/components/auth/AuthContext";
import { readAuthSession, writeAuthSession } from "@/lib/api/config";
import {
  changePasswordApi,
  deleteAccountApi,
  fetchProfile,
  loginWithPassword,
  logoutApi,
  requestLoginCode,
  requestUnifiedEmailAuthCode,
  startRegistration,
  updateProfileApi,
  verifyLoginCode,
  verifyRegistration,
  verifyUnifiedEmailAuthCode,
} from "@/lib/api/auth";
import { navigateTo } from "@/lib/shared/navigation";
import {
  resetSessionProvider,
  Probe,
} from "@/__tests__/components/auth/session/session-provider";

describe("AuthContext", () => {
  beforeEach(resetSessionProvider);

  test("auth actions update session state and redirect on logout", async () => {
    loginWithPassword.mockImplementation(async () => {
      writeAuthSession({
        access: "login-token",
        user: { displayName: "Login User" },
      });
      return { ok: true };
    });
    requestLoginCode.mockResolvedValue({ message: "sent" });
    verifyLoginCode.mockImplementation(async () => {
      writeAuthSession({
        access: "code-token",
        user: { displayName: "Code User" },
      });
      return { ok: true };
    });
    requestUnifiedEmailAuthCode.mockResolvedValue({
      message: "unified code sent",
    });
    verifyUnifiedEmailAuthCode.mockImplementation(async () => {
      writeAuthSession({
        access: "unified-token",
        user: { displayName: "Unified User" },
        next_step: "account",
        requires_profile_completion: false,
      });
      return { ok: true };
    });
    startRegistration.mockResolvedValue({ message: "started" });
    verifyRegistration.mockImplementation(async () => {
      writeAuthSession({
        access: "verify-token",
        user: { displayName: "Verified User" },
      });
      return { ok: true };
    });
    updateProfileApi.mockResolvedValue({ displayName: "Updated User" });
    fetchProfile.mockResolvedValue({ displayName: "Refreshed User" });
    logoutApi.mockResolvedValue();
    changePasswordApi.mockResolvedValue({ message: "changed" });
    deleteAccountApi.mockResolvedValue({ message: "deleted" });

    render(
      <AuthProvider>
        <Probe />
      </AuthProvider>,
    );
    await waitFor(() =>
      expect(screen.getByTestId("loading")).toHaveTextContent("false"),
    );

    await userEvent.click(screen.getByText("login"));
    expect(screen.getByTestId("user")).toHaveTextContent("Login User");
    await userEvent.click(screen.getByText("request-code"));
    expect(requestLoginCode).toHaveBeenCalledWith({ email: "a" });
    await userEvent.click(screen.getByText("verify-login"));
    expect(screen.getByTestId("user")).toHaveTextContent("Code User");
    await userEvent.click(screen.getByText("request-auth-code"));
    expect(requestUnifiedEmailAuthCode).toHaveBeenCalledWith({ email: "a" });
    await userEvent.click(screen.getByText("verify-auth"));
    expect(screen.getByTestId("user")).toHaveTextContent("Unified User");
    expect(readAuthSession().nextStep).toBe("account");
    expect(readAuthSession().requiresProfileCompletion).toBe(false);
    await userEvent.click(screen.getByText("signup"));
    expect(startRegistration).toHaveBeenCalledWith({ email: "a" });
    await userEvent.click(screen.getByText("verify"));
    expect(screen.getByTestId("user")).toHaveTextContent("Verified User");
    await userEvent.click(screen.getByText("update"));
    await waitFor(() =>
      expect(screen.getByTestId("user")).toHaveTextContent("Updated User"),
    );
    await userEvent.click(screen.getByText("refresh"));
    expect(fetchProfile).toHaveBeenCalled();
    await userEvent.click(screen.getByText("token"));
    await waitFor(() => expect(window.__token).toBe("verify-token"));
    await userEvent.click(screen.getByText("logout"));
    expect(navigateTo).toHaveBeenCalledWith("/");
  });
});
