/**
 * @jest-environment jsdom
 */

import "@/__tests__/components/response/support/participant-mocks";

import "@testing-library/jest-dom";

import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import {
  fetchCurrentParticipant,
  joinEvent,
  updateParticipant,
} from "@/lib/api/participants";
import {
  resetParticipant,
  participant,
  renderParticipant,
} from "@/__tests__/components/response/support/participant";
import {
  baseEvent,
  member,
} from "@/__tests__/components/response/support/availability";

describe("participant workflow", () => {
  beforeEach(resetParticipant);

  test("an Available start pre-selects Busy and lets people restore every slot to Available", async () => {
    const availableStart = { ...baseEvent, startingAvailability: "available" };
    joinEvent.mockResolvedValue({
      participant: participant("mine", member.id, member.displayName, {
        availabilityInperson: [1, 1],
        availabilityVirtual: [1, 1],
      }),
    });
    updateParticipant.mockResolvedValue({
      participant: participant("mine", member.id, member.displayName, {
        availabilityInperson: [1, 1],
        availabilityVirtual: [1, 1],
        version: 2,
      }),
    });

    renderParticipant(availableStart);
    await screen.findByRole("heading", { name: "Join Event" });
    expect(
      screen.getByText(
        "Join, mark the times that do not work for you, then submit your response.",
      ),
    ).toBeInTheDocument();
    await userEvent.click(
      screen.getByRole("button", { name: `Join as ${member.displayName}` }),
    );
    await screen.findByText(`Welcome, ${member.displayName}`);
    expect(
      screen.getByText(
        "Every time starts as Available. Paint Busy over the times that do not work for you.",
      ),
    ).toBeInTheDocument();

    const choices = screen.getByRole("group", { name: "Availability status" });
    expect(
      within(choices).getByRole("button", { name: "Busy" }),
    ).toHaveAttribute("aria-pressed", "true");
    expect(
      within(choices).getByRole("button", { name: "Available" }),
    ).toHaveAttribute("aria-pressed", "false");
    expect(
      screen.getByRole("button", { name: "Apply Busy to all" }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Mark all Busy" }),
    ).not.toBeInTheDocument();

    // The pre-selected Busy brush paints 0 over the Available default.
    await userEvent.click(
      screen.getByRole("button", { name: "Paint In-Person" }),
    );
    expect(screen.getByTestId("grid-In-Person")).toHaveTextContent("0,1");
    await waitFor(() =>
      expect(updateParticipant).toHaveBeenLastCalledWith(
        baseEvent.code,
        "mine",
        expect.objectContaining({
          availabilityInperson: [0, 1],
          availabilityVirtual: [1, 1],
        }),
        "token",
      ),
    );

    await userEvent.click(
      screen.getByRole("button", { name: "Mark all Available" }),
    );
    expect(screen.getByTestId("grid-In-Person")).toHaveTextContent("1,1");
    // The mixed editor shows one channel at a time; the autosave payload
    // proves both channels were restored.
    await waitFor(() =>
      expect(updateParticipant).toHaveBeenLastCalledWith(
        baseEvent.code,
        "mine",
        expect.objectContaining({
          availabilityInperson: [1, 1],
          availabilityVirtual: [1, 1],
        }),
        "token",
      ),
    );
  });

  test("a Busy start pre-selects Available and shows Mark all Busy", async () => {
    fetchCurrentParticipant.mockResolvedValue({
      participant: participant("mine", member.id, member.displayName),
      scheduleDataIncluded: true,
    });

    renderParticipant();
    await screen.findByText(`Welcome, ${member.displayName}`);
    const choices = screen.getByRole("group", { name: "Availability status" });
    expect(
      within(choices).getByRole("button", { name: "Available" }),
    ).toHaveAttribute("aria-pressed", "true");
    expect(
      screen.getByRole("button", { name: "Mark all Busy" }),
    ).toBeInTheDocument();
    expect(
      screen.queryByText(/Every time starts as Available/),
    ).not.toBeInTheDocument();
  });
});
