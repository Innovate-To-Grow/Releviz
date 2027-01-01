/**
 * @jest-environment jsdom
 */

import "@/__tests__/components/auth/session/session-mocks";

import "@testing-library/jest-dom";

import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { AuthProvider } from "@/components/auth/AuthContext";
import { writeAuthSession } from "@/lib/api/config";
import {
  changePasswordApi,
  deleteAccountApi,
  fetchAuthSessions,
  revokeAuthSessions,
} from "@/lib/api/auth";
import { navigateTo } from "@/lib/shared/navigation";
import {
  resetSessionProvider,
  Probe,
} from "@/__tests__/components/auth/session/session-provider";

describe("AuthContext", () => {
  beforeEach(resetSessionProvider);

  test("responds to in-memory auth events", async () => {
    render(
      <AuthProvider>
        <Probe />
      </AuthProvider>,
    );
    await waitFor(() =>
      expect(screen.getByTestId("loading")).toHaveTextContent("false"),
    );
    writeAuthSession({ access: "a", user: { displayName: "External" } });
    await waitFor(() =>
      expect(screen.getByTestId("user")).toHaveTextContent("External"),
    );
  });

  test("lists and revokes individual or all sessions", async () => {
    fetchAuthSessions.mockResolvedValue([{ id: "other-session" }]);
    revokeAuthSessions.mockImplementation(async ({ sessionId, all }) => ({
      currentRevoked: all || sessionId === "current-session",
    }));

    render(
      <AuthProvider>
        <Probe />
      </AuthProvider>,
    );
    await waitFor(() =>
      expect(screen.getByTestId("loading")).toHaveTextContent("false"),
    );
    writeAuthSession({ access: "a", user: { displayName: "Session User" } });

    await userEvent.click(screen.getByText("sessions"));
    await waitFor(() =>
      expect(window.__sessions).toEqual([{ id: "other-session" }]),
    );
    await userEvent.click(screen.getByText("revoke-session"));
    expect(revokeAuthSessions).toHaveBeenCalledWith({
      sessionId: "other-session",
    });
    expect(screen.getByTestId("user")).toHaveTextContent("Session User");

    await userEvent.click(screen.getByText("revoke-current"));
    await waitFor(() =>
      expect(screen.getByTestId("user")).toHaveTextContent("none"),
    );

    writeAuthSession({ access: "b", user: { displayName: "Again" } });
    await userEvent.click(screen.getByText("logout-all"));
    expect(revokeAuthSessions).toHaveBeenCalledWith({ all: true });
    await waitFor(() =>
      expect(navigateTo).toHaveBeenCalledWith("/login?status=signed-out-all"),
    );
  });

  test("changes passwords and deletes accounts through security actions", async () => {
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
    writeAuthSession({ access: "a", user: { displayName: "Account User" } });

    await userEvent.click(screen.getByText("change-password"));
    expect(changePasswordApi).toHaveBeenCalledWith({
      currentPassword: "old",
      newPassword: "new-password",
      newPasswordConfirm: "new-password",
    });
    await waitFor(() =>
      expect(navigateTo).toHaveBeenCalledWith("/login?status=password-changed"),
    );
    expect(screen.getByTestId("user")).toHaveTextContent("none");

    writeAuthSession({ access: "b", user: { displayName: "Again" } });
    await userEvent.click(screen.getByText("delete-account"));
    expect(deleteAccountApi).toHaveBeenCalledWith({
      password: "old",
      confirmation: "DELETE",
    });
    await waitFor(() =>
      expect(navigateTo).toHaveBeenCalledWith("/login?status=account-deleted"),
    );
    expect(screen.getByTestId("user")).toHaveTextContent("none");
  });

  test("getToken returns null without a session", async () => {
    render(
      <AuthProvider>
        <Probe />
      </AuthProvider>,
    );
    await waitFor(() =>
      expect(screen.getByTestId("loading")).toHaveTextContent("false"),
    );
    await userEvent.click(screen.getByText("token"));
    await waitFor(() => expect(window.__token).toBeNull());
  });
});
