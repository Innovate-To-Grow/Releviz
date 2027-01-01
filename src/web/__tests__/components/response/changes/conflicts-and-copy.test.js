/**
 * @jest-environment jsdom
 */

import "@/__tests__/components/response/support/participant-mocks";

import "@testing-library/jest-dom";

import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { joinEvent, updateParticipant } from "@/lib/api/participants";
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

  test("surfaces autosave conflicts and reloads the authoritative response", async () => {
    const latest = participant("mine", member.id, member.displayName, {
      availabilityInperson: [0.5, 0],
      availabilityVirtual: [0, 0.5],
      version: 7,
    });
    const conflict = Object.assign(new Error("A newer response exists."), {
      participant: latest,
    });
    updateParticipant.mockRejectedValueOnce(conflict);

    renderParticipant();
    await screen.findByRole("heading", { name: "Join Event" });
    await userEvent.click(
      screen.getByRole("button", { name: `Join as ${member.displayName}` }),
    );
    await screen.findByText(`Welcome, ${member.displayName}`);
    await userEvent.click(
      screen.getByRole("button", { name: "Mark all Busy" }),
    );
    await userEvent.click(
      screen.getByRole("button", { name: "Submit Availability" }),
    );

    expect(
      await screen.findByText("A newer response exists."),
    ).toBeInTheDocument();
    expect(
      screen.getByText("Save the draft successfully before submitting."),
    ).toBeInTheDocument();
    await userEvent.click(
      screen.getByRole("button", { name: "Reload latest response" }),
    );
    expect(screen.getByTestId("grid-In-Person")).toHaveTextContent("0.5,0");
    expect(
      screen.getByText("Draft saved. Submit when you are ready."),
    ).toBeInTheDocument();
  });

  test("copies mixed-mode availability and autosaves the target channel", async () => {
    joinEvent.mockResolvedValue({
      participant: participant("mine", member.id, member.displayName, {
        availabilityInperson: [1, 0.5],
        availabilityVirtual: [0, 0],
      }),
    });
    updateParticipant.mockResolvedValue({
      participant: participant("mine", member.id, member.displayName, {
        availabilityInperson: [1, 0.5],
        availabilityVirtual: [1, 0.5],
        version: 2,
      }),
    });

    renderParticipant();
    await screen.findByRole("heading", { name: "Join Event" });
    await userEvent.click(
      screen.getByRole("button", { name: `Join as ${member.displayName}` }),
    );
    await screen.findByText(`Welcome, ${member.displayName}`);
    await userEvent.click(
      screen.getByRole("button", { name: "Copy In-Person to Virtual" }),
    );
    expect(screen.getByTestId("grid-Virtual")).toHaveTextContent("1,0.5");

    await waitFor(() =>
      expect(updateParticipant).toHaveBeenCalledWith(
        baseEvent.code,
        "mine",
        expect.objectContaining({
          availabilityInperson: [1, 0.5],
          availabilityVirtual: [1, 0.5],
          submitted: 0,
        }),
        "token",
      ),
    );
  });
});
