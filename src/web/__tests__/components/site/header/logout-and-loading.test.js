/**
 * @jest-environment jsdom
 */

import "@/__tests__/components/site/support/page-mocks";

import "@testing-library/jest-dom";

import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import AppHeader from "@/components/layout/AppHeader";
import { useAuth } from "@/components/auth/AuthContext";
import { resetHeader } from "@/__tests__/components/site/support/header";

describe("role-aware headers", () => {
  beforeEach(resetHeader);

  test("account menu does not claim logout when session revocation fails", async () => {
    const logout = jest
      .fn()
      .mockRejectedValue(new Error("Session revocation is unavailable"));
    useAuth.mockReturnValue({
      user: { displayName: "Prachi", email: "prachi@example.com" },
      loading: false,
      logout,
    });
    render(<AppHeader pageTitle="Event" />);

    await userEvent.click(screen.getByRole("button", { name: "Prachi" }));
    await userEvent.click(screen.getByRole("menuitem", { name: "Log out" }));

    expect(logout).toHaveBeenCalledTimes(1);
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Session revocation is unavailable",
    );
    expect(screen.getByRole("button", { name: "Prachi" })).toBeInTheDocument();
  });

  test("AppHeader handles loading and signed-out states", () => {
    useAuth.mockReturnValue({ user: null, loading: true, logout: jest.fn() });
    const loading = render(<AppHeader pageTitle="My Dashboard" />);
    expect(
      screen.queryByRole("link", { name: "Log in" }),
    ).not.toBeInTheDocument();
    loading.unmount();

    useAuth.mockReturnValue({ user: null, loading: false, logout: jest.fn() });
    render(<AppHeader pageTitle="My Dashboard" />);
    expect(screen.getByRole("link", { name: "Sign in" })).toHaveAttribute(
      "href",
      "/login",
    );
  });
});
