/**
 * @jest-environment jsdom
 */

import "@/__tests__/components/site/support/page-mocks";

import "@testing-library/jest-dom";

import { render, screen } from "@testing-library/react";
import { useAuth } from "@/components/auth/AuthContext";
import SettingsPage from "@/app/settings/page";
import { navigateTo } from "@/lib/shared/navigation";
import { resetPages } from "@/__tests__/components/site/support/pages";
import { checkProfile } from "@/__tests__/components/site/settings/profile-form";
import { checkSessions } from "@/__tests__/components/site/settings/sessions";
import {
  checkPasswordChange,
  checkDeletion,
} from "@/__tests__/components/site/settings/account-actions";

describe("app pages", () => {
  beforeEach(resetPages);

  test("Settings redirects unauthenticated users and saves profiles", async () => {
    useAuth.mockReturnValue({
      user: null,
      loading: false,
      updateProfile: jest.fn(),
    });
    const unauthenticated = render(<SettingsPage />);
    expect(navigateTo).toHaveBeenCalledTimes(1);
    const settingsLoginUrl = new URL(
      navigateTo.mock.calls[0][0],
      "https://releviz.test",
    );
    expect(settingsLoginUrl.pathname).toBe("/login");
    expect(settingsLoginUrl.searchParams.get("next")).toBe("/settings");
    unauthenticated.unmount();

    const updateProfile = jest.fn().mockResolvedValue({});
    const listSessions = jest.fn().mockResolvedValue([
      {
        id: "current",
        current: true,
        userAgent: "Browser A",
        lastSeenAt: "2026-07-16T12:00:00.000Z",
        ipAddress: "203.0.113.1",
      },
      {
        id: "other",
        current: false,
        userAgent: "",
        lastSeenAt: "2026-07-15T12:00:00.000Z",
        ipAddress: null,
      },
    ]);
    const revokeSession = jest.fn();
    const logoutAll = jest.fn();
    const changePassword = jest.fn();
    const deleteAccount = jest.fn();
    useAuth.mockReturnValue({
      loading: false,
      updateProfile,
      listSessions,
      revokeSession,
      logoutAll,
      changePassword,
      deleteAccount,
      user: {
        id: "u1",
        email: "ada@example.com",
        firstName: "Ada",
        lastName: "Lovelace",
        organization: "Releviz",
        title: "Engineer",
      },
    });
    const authenticated = render(<SettingsPage />);
    await checkProfile(updateProfile);

    await checkSessions(revokeSession, logoutAll);

    await checkPasswordChange(changePassword);

    await checkDeletion(deleteAccount);
    authenticated.unmount();

    useAuth.mockReturnValue({
      loading: false,
      updateProfile,
      listSessions: jest.fn().mockResolvedValue([]),
      revokeSession,
      logoutAll,
      changePassword,
      deleteAccount,
      user: { id: "u2", email: "empty@example.com" },
    });
    const empty = render(<SettingsPage />);
    expect(
      await screen.findByText("No active sessions were found."),
    ).toBeInTheDocument();
    empty.unmount();

    useAuth.mockReturnValue({
      loading: false,
      updateProfile,
      listSessions: jest.fn().mockRejectedValue(new Error("No sessions")),
      revokeSession,
      logoutAll,
      changePassword,
      deleteAccount,
      user: { id: "u3", email: "error@example.com" },
    });
    const failedSessions = render(<SettingsPage />);
    expect(await screen.findByText("No sessions")).toBeInTheDocument();
    failedSessions.unmount();

    useAuth.mockReturnValue({
      loading: false,
      updateProfile,
      listSessions: jest.fn().mockRejectedValue(new Error()),
      revokeSession,
      logoutAll,
      changePassword,
      deleteAccount,
      user: { id: "u4", email: "error2@example.com" },
    });
    render(<SettingsPage />);
    expect(
      await screen.findByText("Unable to load active sessions."),
    ).toBeInTheDocument();
  });
});
