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
  fetchTempAccessSession,
  logoutTempAccess,
  updateTempAccessParticipant,
} from "@/lib/api/tempAccess";
import { navigateTo } from "@/lib/shared/navigation";
import {
  resetSession,
  restoreSession,
} from "@/__tests__/components/temporary-access/support/session";
import {
  session,
  participant,
} from "@/__tests__/components/temporary-access/support/temporary-event";

describe("temporary event access page", () => {
  beforeEach(resetSession);

  afterEach(restoreSession);

  test("flushes a pending autosave before navigating to full-account upgrade", async () => {
    render(<TempAccessClient />);
    expect(
      await screen.findByRole("heading", { name: "Design review" }),
    ).toBeInTheDocument();

    await userEvent.click(
      screen.getByRole("button", { name: "Paint in-person" }),
    );
    await userEvent.click(
      screen.getByRole("link", { name: "Upgrade to full access" }),
    );

    await waitFor(() =>
      expect(updateTempAccessParticipant).toHaveBeenCalledWith("ABC123", {
        availabilityInperson: [1, 0],
        availabilityVirtual: [0, 0],
        submitted: 0,
        expectedVersion: 1,
      }),
    );
    await waitFor(() =>
      expect(navigateTo).toHaveBeenCalledWith(
        "/signup?upgrade=temporary&code=ABC123&next=%2Fevent%3Fcode%3DABC123",
      ),
    );
    expect(
      updateTempAccessParticipant.mock.invocationCallOrder[0],
    ).toBeLessThan(navigateTo.mock.invocationCallOrder[0]);
  });

  test("stays on the event when a pending draft cannot be flushed before sign out", async () => {
    updateTempAccessParticipant.mockRejectedValueOnce(
      new Error("Save unavailable"),
    );
    render(<TempAccessClient />);
    expect(
      await screen.findByRole("heading", { name: "Design review" }),
    ).toBeInTheDocument();

    await userEvent.click(
      screen.getByRole("button", { name: "Paint in-person" }),
    );
    await userEvent.click(screen.getByRole("button", { name: "Sign out" }));

    expect(
      await screen.findByText(/resolve the save error before signing out/i),
    ).toBeInTheDocument();
    expect(logoutTempAccess).not.toHaveBeenCalled();
    expect(
      screen.getByRole("heading", { name: "Design review" }),
    ).toBeInTheDocument();
  });

  test("autosaves a draft without re-reading the session", async () => {
    jest.useFakeTimers();
    fetchTempAccessSession.mockResolvedValueOnce(
      session({ participant: participant({ submitted: true }) }),
    );

    render(<TempAccessClient />);
    expect(
      await screen.findByRole("heading", { name: "Your schedule" }),
    ).toBeInTheDocument();
    expect(screen.getByText("Submitted")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Paint in-person" }));
    await act(async () => {
      jest.advanceTimersByTime(701);
      await Promise.resolve();
    });

    await waitFor(() => expect(updateTempAccessParticipant).toHaveBeenCalled());
    // The response is a draft again, and nothing else needs refreshing:
    // there is no shared view for a participant to keep current.
    expect(screen.queryByText("Submitted")).not.toBeInTheDocument();
    expect(fetchTempAccessSession).toHaveBeenCalledTimes(1);
    jest.useRealTimers();
  });
});
