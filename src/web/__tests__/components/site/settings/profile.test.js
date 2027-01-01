/**
 * @jest-environment jsdom
 */

import "@/__tests__/components/site/support/page-mocks";

import "@testing-library/jest-dom";

import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useAuth } from "@/components/auth/AuthContext";
import SettingsPage from "@/app/settings/page";
import { navigateTo } from "@/lib/shared/navigation";
import { resetPages } from "@/__tests__/components/site/support/pages";

describe("app pages", () => {
  beforeEach(resetPages);

  test("profile completion stays focused and continues directly into an event response", async () => {
    window.history.replaceState(
      {},
      "",
      "/settings?complete_profile=1&next=%2Fevent%3Fcode%3DABC123",
    );
    const updateProfile = jest.fn().mockResolvedValue({});
    const listSessions = jest.fn().mockResolvedValue([]);
    useAuth.mockReturnValue({
      loading: false,
      updateProfile,
      listSessions,
      revokeSession: jest.fn(),
      logoutAll: jest.fn(),
      changePassword: jest.fn(),
      deleteAccount: jest.fn(),
      user: {
        id: "new-user",
        email: "new@example.com",
        firstName: "",
        lastName: "",
      },
    });

    render(<SettingsPage />);

    expect(
      screen.getByRole("heading", { name: "Complete your profile" }),
    ).toBeInTheDocument();
    expect(screen.getByLabelText("Email address")).toHaveValue(
      "new@example.com",
    );
    expect(screen.getByLabelText("Email address")).toHaveAttribute("readonly");
    expect(screen.getByLabelText("First name")).toBeRequired();
    expect(screen.getByLabelText("First name")).toHaveAttribute(
      "autocomplete",
      "given-name",
    );
    expect(screen.getByLabelText("Last name")).toBeRequired();
    expect(screen.getByLabelText("Last name")).toHaveAttribute(
      "autocomplete",
      "family-name",
    );
    expect(
      screen.queryByRole("heading", { name: "Active sessions" }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("heading", { name: "Change password" }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("heading", { name: "Delete account" }),
    ).not.toBeInTheDocument();
    expect(listSessions).not.toHaveBeenCalled();

    await userEvent.type(screen.getByLabelText("First name"), "New");
    await userEvent.type(screen.getByLabelText("Last name"), "Member");
    await userEvent.click(
      screen.getByRole("button", { name: "Continue to event" }),
    );

    await waitFor(() =>
      expect(updateProfile).toHaveBeenCalledWith({
        first_name: "New",
        last_name: "Member",
      }),
    );
    expect(navigateTo).toHaveBeenCalledWith("/event?code=ABC123&respond=1");
  });

  test("profile completion rejects an unsafe destination", async () => {
    window.history.replaceState(
      {},
      "",
      "/settings?complete_profile=1&next=%2F%2Fevil.example",
    );
    const updateProfile = jest.fn().mockResolvedValue({});
    const listSessions = jest.fn().mockResolvedValue([]);
    useAuth.mockReturnValue({
      loading: false,
      updateProfile,
      listSessions,
      revokeSession: jest.fn(),
      logoutAll: jest.fn(),
      changePassword: jest.fn(),
      deleteAccount: jest.fn(),
      user: {
        id: "new-user",
        email: "new@example.com",
        firstName: "New",
        lastName: "Member",
      },
    });

    render(<SettingsPage />);
    await userEvent.click(screen.getByRole("button", { name: "Continue" }));

    await waitFor(() => expect(updateProfile).toHaveBeenCalled());
    expect(navigateTo).toHaveBeenCalledWith("/dashboard");
    expect(listSessions).not.toHaveBeenCalled();
  });
});
