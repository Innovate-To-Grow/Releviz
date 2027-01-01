/**
 * @jest-environment jsdom
 */

import "@/__tests__/components/response/support/participant-mocks";

import "@testing-library/jest-dom";

import { act, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import {
  fetchCurrentParticipant,
  updateParticipant,
} from "@/lib/api/participants";
import { fetchEvent } from "@/lib/api/events";
import {
  resetParticipant,
  participant,
  renderParticipant,
} from "@/__tests__/components/response/support/participant";
import {
  member,
  baseEvent,
} from "@/__tests__/components/response/support/availability";

describe("participant workflow", () => {
  beforeEach(resetParticipant);

  test("refresh still reloads the response when the event read fails", async () => {
    fetchCurrentParticipant.mockResolvedValue({
      participant: participant("mine", member.id, member.displayName),
      scheduleDataIncluded: true,
    });
    fetchEvent.mockRejectedValue(new Error("Event unavailable"));

    renderParticipant();
    await screen.findByText(`Welcome, ${member.displayName}`);
    await userEvent.click(screen.getByRole("button", { name: "Refresh" }));
    await waitFor(() =>
      expect(fetchCurrentParticipant).toHaveBeenCalledTimes(2),
    );
    expect(screen.queryByText("Event unavailable")).not.toBeInTheDocument();
  });

  test("aborts refresh when the pending draft cannot be saved", async () => {
    fetchCurrentParticipant.mockResolvedValueOnce({
      participant: participant("mine", member.id, member.displayName),
      scheduleDataIncluded: true,
    });
    updateParticipant.mockRejectedValueOnce(new Error("Network unavailable"));

    renderParticipant();
    await screen.findByText(`Welcome, ${member.displayName}`);
    await userEvent.click(
      screen.getByRole("button", { name: "Paint In-Person" }),
    );
    await userEvent.click(screen.getByRole("button", { name: "Refresh" }));

    expect(await screen.findByText("Network unavailable")).toBeInTheDocument();
    expect(fetchCurrentParticipant).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId("grid-In-Person")).toHaveTextContent("1,0");
  });

  test("locks an open participant editor when its deadline arrives", async () => {
    jest.useFakeTimers();
    jest.setSystemTime(new Date("2026-08-18T08:00:00Z"));
    fetchCurrentParticipant.mockResolvedValue({
      participant: participant("mine", member.id, member.displayName),
      scheduleDataIncluded: true,
    });

    const view = renderParticipant({
      ...baseEvent,
      responseDeadline: "2026-08-18T08:00:01Z",
    });
    await act(async () => {
      jest.advanceTimersByTime(0);
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(
      screen.getByText(`Welcome, ${member.displayName}`),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Submit Availability" }),
    ).toBeEnabled();

    act(() => {
      jest.advanceTimersByTime(1001);
    });
    expect(
      screen.getByText("The response deadline has passed."),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Submit Availability" }),
    ).toBeDisabled();

    view.unmount();
    jest.useRealTimers();
  });
});
