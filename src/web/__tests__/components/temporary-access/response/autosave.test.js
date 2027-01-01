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
import TempAccessClient from "@/app/temp-access/TempAccessClient";
import {
  fetchTempAccessSession,
  updateTempAccessParticipant,
} from "@/lib/api/tempAccess";
import {
  resetSession,
  restoreSession,
} from "@/__tests__/components/temporary-access/support/session";
import {
  participant,
  session,
} from "@/__tests__/components/temporary-access/support/temporary-event";

describe("temporary event access page", () => {
  beforeEach(resetSession);

  afterEach(restoreSession);

  test("autosaves with a version and requires an explicit reload after a conflict", async () => {
    jest.useFakeTimers();
    const conflict = participant({ availabilityInperson: [1, 1], version: 9 });
    fetchTempAccessSession
      .mockResolvedValueOnce(session())
      .mockResolvedValueOnce(session({ participant: conflict }));
    updateTempAccessParticipant.mockRejectedValueOnce(
      Object.assign(new Error("Version conflict"), {
        status: 409,
        participant: conflict,
      }),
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

    await waitFor(() =>
      expect(updateTempAccessParticipant).toHaveBeenCalledWith("ABC123", {
        availabilityInperson: [1, 0],
        availabilityVirtual: [0, 0],
        submitted: 0,
        expectedVersion: 1,
      }),
    );
    expect(
      await screen.findByText(/schedule changed somewhere else/i),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Paint in-person" }),
    ).toBeDisabled();

    fireEvent.click(
      screen.getByRole("button", { name: "Reload latest response" }),
    );
    await waitFor(() =>
      expect(screen.getByTestId("schedule-editor")).toHaveTextContent("1,1"),
    );
    expect(
      screen.getByRole("button", { name: "Paint in-person" }),
    ).not.toBeDisabled();
  });

  test("reloads the latest response after a shared-response conflict", async () => {
    jest.useFakeTimers();
    const latestDraft = participant({
      availabilityInperson: [0.5, 0],
      submitted: false,
      version: 9,
    });
    fetchTempAccessSession
      .mockResolvedValueOnce(
        session({ participant: participant({ submitted: true }) }),
      )
      .mockResolvedValueOnce(session({ participant: latestDraft }));
    updateTempAccessParticipant.mockRejectedValueOnce(
      Object.assign(new Error("Version conflict"), {
        status: 409,
        participant: latestDraft,
      }),
    );

    render(<TempAccessClient />);
    expect(
      await screen.findByRole("heading", { name: "Your schedule" }),
    ).toBeInTheDocument();
    // A temporary participant never sees anyone else's availability.
    expect(
      screen.queryByRole("heading", { name: /group availability/i }),
    ).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Paint in-person" }));
    await act(async () => {
      jest.advanceTimersByTime(701);
      await Promise.resolve();
    });

    expect(
      await screen.findByText(/schedule changed somewhere else/i),
    ).toBeInTheDocument();
    fireEvent.click(
      screen.getByRole("button", { name: "Reload latest response" }),
    );

    await waitFor(() =>
      expect(fetchTempAccessSession).toHaveBeenCalledTimes(2),
    );
    await waitFor(() =>
      expect(screen.getByTestId("schedule-editor")).toHaveTextContent("0.5,0"),
    );
    expect(
      screen.queryByRole("heading", { name: /group availability/i }),
    ).not.toBeInTheDocument();
  });
});
