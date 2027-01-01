/**
 * @jest-environment jsdom
 */

import "@/__tests__/components/site/support/page-mocks";

import "@testing-library/jest-dom";

import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import AppHeader from "@/components/layout/AppHeader";
import { useAuth } from "@/components/auth/AuthContext";
import { resetHeader } from "@/__tests__/components/site/support/header";

describe("role-aware headers", () => {
  beforeEach(resetHeader);

  test("AppHeader shows page context and handles authenticated navigation", async () => {
    const logout = jest.fn().mockResolvedValue();
    useAuth.mockReturnValue({
      user: { displayName: "Prachi", email: "prachi@example.com" },
      loading: false,
      logout,
    });

    render(<AppHeader pageTitle="Create event" contextLabel="Organizer" />);

    expect(screen.getByText("Create event")).toBeInTheDocument();
    expect(screen.getByText("Organizer")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Prachi" }));
    expect(screen.getByRole("menuitem", { name: "Settings" })).toHaveAttribute(
      "href",
      "/settings",
    );
    fireEvent.click(screen.getByRole("menuitem", { name: "Log out" }));
    await waitFor(() => expect(logout).toHaveBeenCalled());
  });

  test("account menu supports arrow navigation and restores trigger focus", () => {
    render(<AppHeader pageTitle="My Dashboard" />);

    const trigger = screen.getByRole("button", { name: "Prachi" });
    trigger.focus();
    fireEvent.keyDown(trigger, { key: "ArrowDown" });

    const dashboardItem = screen.getByRole("menuitem", {
      name: "My Dashboard",
    });
    expect(dashboardItem).toHaveFocus();

    fireEvent.keyDown(dashboardItem, { key: "ArrowDown" });
    expect(screen.getByRole("menuitem", { name: "Settings" })).toHaveFocus();

    fireEvent.keyDown(document, { key: "Escape" });
    expect(trigger).toHaveFocus();
  });
});
