/**
 * @jest-environment jsdom
 */

import "@/__tests__/components/temporary-access/support/session-mocks";

import "@testing-library/jest-dom";

import { screen } from "@testing-library/react";
import {
  resetSession,
  restoreSession,
} from "@/__tests__/components/temporary-access/support/session";
import {
  fetchTempAccessSession,
  openTempAccess,
  updateTempAccessParticipant,
} from "@/lib/api/tempAccess";
import { render, fireEvent, act } from "@testing-library/react";
import TempAccessClient from "@/app/temp-access/TempAccessClient";
import { route } from "@/__tests__/components/temporary-access/support/session-mocks";
import {
  failure,
  SESSION_EXPIRED_TEXT,
} from "@/__tests__/components/temporary-access/support/invitation";
import { session } from "@/__tests__/components/temporary-access/support/temporary-event";
beforeEach(resetSession);
afterEach(restoreSession);

describe("temporary event access page", () => {
  test("asks for the invitation link when there is no session and no link", async () => {
    fetchTempAccessSession.mockRejectedValueOnce(
      Object.assign(new Error("gone"), { status: 401 }),
    );
    render(<TempAccessClient />);
    expect(
      await screen.findByRole("heading", { name: "Access link required" }),
    ).toBeInTheDocument();
    expect(fetchTempAccessSession).toHaveBeenCalledTimes(1);
    expect(openTempAccess).not.toHaveBeenCalled();
  });

  test("asks for the invitation link when the address has no event code", async () => {
    route.searchParams = new URLSearchParams();
    render(<TempAccessClient />);
    expect(
      await screen.findByRole("heading", { name: "Access link required" }),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        "Open the temporary access link in your invitation email.",
      ),
    ).toBeInTheDocument();
    expect(fetchTempAccessSession).not.toHaveBeenCalled();
    expect(openTempAccess).not.toHaveBeenCalled();
  });

  test("tells people to open the link again when the temporary session expires", async () => {
    jest.useFakeTimers();
    updateTempAccessParticipant.mockRejectedValueOnce(
      failure("Session expired", 401),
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
    expect(screen.getByText(SESSION_EXPIRED_TEXT)).toBeInTheDocument();
    expect(screen.queryByText(/verify again/i)).not.toBeInTheDocument();
  });

  test("tells people to open the link again when the session is gone while re-reading a rejected write", async () => {
    jest.useFakeTimers();
    fetchTempAccessSession
      .mockResolvedValueOnce(session())
      .mockRejectedValueOnce(failure("Session expired", 401));
    updateTempAccessParticipant.mockRejectedValueOnce(
      failure("Version conflict", 409),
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
    expect(screen.getByText(SESSION_EXPIRED_TEXT)).toBeInTheDocument();
  });
});
