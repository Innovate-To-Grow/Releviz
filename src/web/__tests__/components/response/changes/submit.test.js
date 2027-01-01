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
import {
  resetParticipant,
  participant,
  renderParticipant,
} from "@/__tests__/components/response/support/participant";
import { member } from "@/__tests__/components/response/support/availability";

describe("participant workflow", () => {
  beforeEach(resetParticipant);

  test("joins, autosaves changed availability, and submits a valid response", async () => {
    updateParticipant
      .mockResolvedValueOnce({
        participant: participant("mine", member.id, member.displayName, {
          availabilityInperson: [1, 1],
          availabilityVirtual: [1, 1],
          version: 2,
        }),
      })
      .mockResolvedValueOnce({
        participant: participant("mine", member.id, member.displayName, {
          availabilityInperson: [1, 1],
          availabilityVirtual: [1, 1],
          submitted: true,
          version: 3,
        }),
      });

    renderParticipant();
    expect(
      await screen.findByRole("heading", { name: "Join Event" }),
    ).toBeInTheDocument();

    await userEvent.click(
      screen.getByRole("button", { name: `Join as ${member.displayName}` }),
    );
    expect(
      await screen.findByText(`Welcome, ${member.displayName}`),
    ).toBeInTheDocument();
    await userEvent.click(
      screen.getByRole("button", { name: "Apply Available to all" }),
    );
    await userEvent.click(
      screen.getByRole("button", { name: "Submit Availability" }),
    );

    await waitFor(() => expect(updateParticipant).toHaveBeenCalledTimes(2));
    expect(updateParticipant.mock.calls[0][2]).toEqual({
      availabilityInperson: [1, 1],
      availabilityVirtual: [1, 1],
      submitted: 0,
      expectedVersion: 1,
    });
    expect(updateParticipant.mock.calls[1][2]).toEqual({
      submitted: 1,
      expectedVersion: 2,
    });
    expect(await screen.findByText("Schedule submitted.")).toBeInTheDocument();
  });

  test("marks everything busy, reports a failed submit, and warns before unloading", async () => {
    fetchCurrentParticipant.mockResolvedValue({
      participant: participant("mine", member.id, member.displayName, {
        availabilityInperson: [1, 1],
        availabilityVirtual: [1, 1],
      }),
      scheduleDataIncluded: true,
    });
    let release;
    updateParticipant
      .mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            release = resolve;
          }),
      )
      .mockRejectedValueOnce(new Error("Network unavailable"));
    renderParticipant();
    expect(
      await screen.findByText(`Welcome, ${member.displayName}`),
    ).toBeInTheDocument();
    const dispatchUnload = () => {
      const unload = new Event("beforeunload", { cancelable: true });
      window.dispatchEvent(unload);
      return unload.defaultPrevented;
    };
    expect(dispatchUnload()).toBe(false);
    await userEvent.click(
      screen.getByRole("button", { name: "Mark all Busy" }),
    );
    expect(dispatchUnload()).toBe(true);
    await waitFor(() => expect(release).toBeDefined());
    await act(async () => {
      release({
        participant: participant("mine", member.id, member.displayName, {
          availabilityInperson: [0, 0],
          availabilityVirtual: [0, 0],
          version: 2,
        }),
      });
    });
    expect(
      await screen.findByText("Draft saved. Submit when you are ready."),
    ).toBeInTheDocument();
    expect(updateParticipant.mock.calls[0][2]).toEqual({
      availabilityInperson: [0, 0],
      availabilityVirtual: [0, 0],
      submitted: 0,
      expectedVersion: 1,
    });
    expect(dispatchUnload()).toBe(false);

    await userEvent.click(
      screen.getByRole("button", { name: "Submit Availability" }),
    );
    expect(
      await screen.findByText("Failed to submit: Network unavailable"),
    ).toBeInTheDocument();
  });
});
