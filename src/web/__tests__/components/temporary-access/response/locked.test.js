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
  session,
  event,
} from "@/__tests__/components/temporary-access/support/temporary-event";

describe("temporary event access page", () => {
  beforeEach(resetSession);

  afterEach(restoreSession);

  test.each(["closed", "archived"])(
    "reloads and locks the schedule when the event is remotely %s",
    async (status) => {
      jest.useFakeTimers();
      fetchTempAccessSession
        .mockResolvedValueOnce(session())
        .mockResolvedValueOnce(session({ event: { ...event, status } }));
      updateTempAccessParticipant.mockRejectedValueOnce(
        Object.assign(
          new Error(`Responses are locked while this event is ${status}.`),
          {
            status: 409,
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

      await waitFor(() =>
        expect(fetchTempAccessSession).toHaveBeenCalledTimes(2),
      );
      expect(
        (
          await screen.findAllByText(
            `Responses are locked while this event is ${status}.`,
          )
        ).length,
      ).toBeGreaterThan(0);
      expect(
        screen.getByRole("button", { name: "Paint in-person" }),
      ).toBeDisabled();
      expect(
        screen.queryByRole("button", { name: "Retry save" }),
      ).not.toBeInTheDocument();
    },
  );

  test("locks an excluded response instead of retrying a server-denied write", async () => {
    jest.useFakeTimers();
    fetchTempAccessSession
      .mockResolvedValueOnce(session())
      .mockResolvedValueOnce(session());
    updateTempAccessParticipant.mockRejectedValueOnce(
      Object.assign(
        new Error("Excluded participants cannot change availability"),
        { status: 403 },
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

    await waitFor(() =>
      expect(fetchTempAccessSession).toHaveBeenCalledTimes(2),
    );
    expect(
      (
        await screen.findAllByText(
          "Excluded participants cannot change availability",
        )
      ).length,
    ).toBeGreaterThan(0);
    expect(
      screen.getByRole("button", { name: "Paint in-person" }),
    ).toBeDisabled();
    expect(
      screen.queryByRole("button", { name: "Retry save" }),
    ).not.toBeInTheDocument();
  });
});
