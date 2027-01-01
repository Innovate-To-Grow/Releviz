/**
 * @jest-environment jsdom
 */

import "@/__tests__/components/site/support/page-mocks";

import "@testing-library/jest-dom";

import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import AccountMenu from "@/components/layout/AccountMenu";
import { useAuth } from "@/components/auth/AuthContext";
import { resetHeader } from "@/__tests__/components/site/support/header";

describe("role-aware headers", () => {
  beforeEach(resetHeader);

  test("AccountMenu renders the signed-out entry point and hides while loading", () => {
    useAuth.mockReturnValue({ user: null, loading: true, logout: jest.fn() });
    const { rerender } = render(<AccountMenu signedOutLabel="Log in" />);
    expect(screen.queryByRole("navigation")).not.toBeInTheDocument();
    useAuth.mockReturnValue({ user: null, loading: false, logout: jest.fn() });
    rerender(<AccountMenu signedOutLabel="Log in" />);
    expect(screen.getByRole("link", { name: "Log in" })).toHaveAttribute(
      "href",
      "/login",
    );
  });

  test("AccountMenu closes on outside presses, wraps keyboard focus, and reports logout failures", async () => {
    const logout = jest.fn().mockRejectedValue(new Error("Session busy"));
    useAuth.mockReturnValue({
      user: { displayName: "Prachi" },
      loading: false,
      logout,
    });
    render(
      <div>
        <button type="button">Elsewhere</button>
        <AccountMenu />
      </div>,
    );
    const trigger = screen.getByRole("button", { name: "Prachi" });
    fireEvent.click(trigger);
    expect(trigger).toHaveAttribute("aria-expanded", "true");
    // The header only shows an email when the account has one.
    expect(screen.queryByText(/@/)).not.toBeInTheDocument();
    fireEvent.pointerDown(screen.getByRole("button", { name: "Elsewhere" }));
    expect(trigger).toHaveAttribute("aria-expanded", "false");

    fireEvent.keyDown(trigger, { key: "ArrowUp" });
    const items = screen.getAllByRole("menuitem");
    expect(items[0]).toHaveFocus();
    fireEvent.keyDown(items[0], { key: "ArrowUp" });
    expect(items[items.length - 1]).toHaveFocus();
    fireEvent.keyDown(items[items.length - 1], { key: "ArrowDown" });
    expect(items[0]).toHaveFocus();
    fireEvent.keyDown(items[0], { key: "End" });
    expect(items[items.length - 1]).toHaveFocus();
    fireEvent.keyDown(items[items.length - 1], { key: "Home" });
    expect(items[0]).toHaveFocus();
    fireEvent.keyDown(items[0], { key: "Tab" });
    expect(items[0]).toHaveFocus();
    const settings = screen.getByRole("menuitem", { name: "Settings" });
    // jsdom cannot navigate; the menu still closes on the item's click.
    settings.addEventListener("click", (event) => event.preventDefault());
    fireEvent.click(settings);
    expect(trigger).toHaveAttribute("aria-expanded", "false");

    fireEvent.click(trigger);
    await act(async () => {
      fireEvent.click(screen.getByRole("menuitem", { name: "Log out" }));
    });
    await waitFor(() =>
      expect(screen.getByRole("alert")).toHaveTextContent("Session busy"),
    );
    expect(trigger).toHaveAttribute("aria-expanded", "false");
    fireEvent.click(screen.getByRole("button", { name: "Dismiss" }));
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });
});
