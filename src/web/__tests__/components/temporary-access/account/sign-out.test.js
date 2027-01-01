/**
 * @jest-environment jsdom
 */

import "@/__tests__/components/temporary-access/support/session-mocks";

import "@testing-library/jest-dom";

import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import TempAccessClient from "@/app/temp-access/TempAccessClient";
import {
  logoutTempAccess,
  updateTempAccessParticipant,
} from "@/lib/api/tempAccess";
import {
  resetSession,
  restoreSession,
} from "@/__tests__/components/temporary-access/support/session";

describe("temporary event access page", () => {
  beforeEach(resetSession);

  afterEach(restoreSession);

  test("exits temporary access when the account upgrades in another session", async () => {
    jest.useFakeTimers();
    updateTempAccessParticipant.mockRejectedValueOnce(
      Object.assign(
        new Error("This account now has full access. Sign in to continue."),
        {
          status: 403,
          errorCode: "temp_account_upgraded",
        },
      ),
    );

    render(<TempAccessClient />);
    expect(
      await screen.findByRole("heading", { name: "Design review" }),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Paint in-person" }));
    await act(async () => {
      jest.advanceTimersByTime(701);
      await Promise.resolve();
    });

    expect(
      await screen.findByRole("heading", { name: "Temporary access ended" }),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/account now has full access/i),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("heading", { name: "Design review" }),
    ).not.toBeInTheDocument();
  });

  test("submits the shared response and signs out of only the temporary session", async () => {
    render(<TempAccessClient />);
    expect(
      await screen.findByRole("heading", { name: "Design review" }),
    ).toBeInTheDocument();

    await userEvent.click(
      screen.getByRole("button", { name: "Submit availability" }),
    );
    await waitFor(() =>
      expect(updateTempAccessParticipant).toHaveBeenCalledWith("ABC123", {
        submitted: 1,
        expectedVersion: 1,
      }),
    );

    await userEvent.click(screen.getByRole("button", { name: "Sign out" }));
    await waitFor(() =>
      expect(logoutTempAccess).toHaveBeenCalledWith("ABC123"),
    );
    expect(
      await screen.findByRole("heading", { name: "You are signed out" }),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        "Open the link in your invitation email whenever you need to access this event again.",
      ),
    ).toBeInTheDocument();
  });

  test("does not claim sign-out when the server cannot revoke the temporary session", async () => {
    logoutTempAccess.mockRejectedValueOnce(new Error("Network unavailable"));
    render(<TempAccessClient />);
    expect(
      await screen.findByRole("heading", { name: "Design review" }),
    ).toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "Sign out" }));

    expect(
      await screen.findByText(
        /sign out could not be confirmed.*session may still be active/i,
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: "Design review" }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("heading", { name: "You are signed out" }),
    ).not.toBeInTheDocument();
  });
});
