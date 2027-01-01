/**
 * @jest-environment jsdom
 */

import "@/__tests__/components/site/support/page-mocks";

import "@testing-library/jest-dom";

import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import AppHeader from "@/components/layout/AppHeader";
import { useAuth } from "@/components/auth/AuthContext";
import {
  resetHeader,
  PendingDraftGuard,
} from "@/__tests__/components/site/support/header";

describe("role-aware headers", () => {
  beforeEach(resetHeader);

  test("holds browser Back on the current entry until pending work is saved", async () => {
    window.history.replaceState({ page: "previous" }, "", "/previous");
    window.history.pushState({ page: "event" }, "", "/event");
    let pending = true;
    let completeFlush;
    const flush = jest.fn(
      () =>
        new Promise((resolve) => {
          completeFlush = (saved) => {
            if (saved) pending = false;
            resolve(saved);
          };
        }),
    );
    const view = render(
      <PendingDraftGuard flush={flush} hasPending={() => pending} />,
    );

    act(() => window.history.back());
    await waitFor(() => expect(flush).toHaveBeenCalledTimes(1));
    expect(window.location.pathname).toBe("/event");

    await act(async () => completeFlush(true));
    await waitFor(() => expect(window.location.pathname).toBe("/previous"));

    view.unmount();
    window.history.replaceState({}, "", "/");
  });

  test("account logout waits for pending schedule work and stays signed in on save failure", async () => {
    const logout = jest.fn();
    const flush = jest.fn().mockResolvedValue(false);
    useAuth.mockReturnValue({
      user: { displayName: "Prachi", email: "prachi@example.com" },
      loading: false,
      logout,
    });
    render(
      <>
        <PendingDraftGuard flush={flush} />
        <AppHeader pageTitle="Event" />
      </>,
    );

    await userEvent.click(screen.getByRole("button", { name: "Prachi" }));
    await userEvent.click(screen.getByRole("menuitem", { name: "Log out" }));

    expect(flush).toHaveBeenCalledTimes(1);
    expect(logout).not.toHaveBeenCalled();
    expect(await screen.findByRole("alert")).toHaveTextContent(
      /latest schedule changes could not be saved/i,
    );
  });
});
