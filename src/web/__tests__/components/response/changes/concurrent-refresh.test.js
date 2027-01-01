/**
 * @jest-environment jsdom
 */

import "@/__tests__/components/response/support/participant-mocks";

import "@testing-library/jest-dom";

import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import EventContext from "@/components/event/EventContext";
import ParticipantView from "@/components/schedule/ParticipantView";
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

  test("a refresh started before a paint cannot overwrite the completed autosave", async () => {
    const original = participant("mine", member.id, member.displayName);
    let finishRefresh;
    fetchCurrentParticipant
      .mockResolvedValueOnce({ participant: original })
      .mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            finishRefresh = resolve;
          }),
      );
    updateParticipant.mockResolvedValueOnce({
      participant: { ...original, availabilityInperson: [1, 0], version: 2 },
    });

    renderParticipant();
    await screen.findByText(`Welcome, ${member.displayName}`);
    await userEvent.click(screen.getByRole("button", { name: "Refresh" }));
    await waitFor(() =>
      expect(fetchCurrentParticipant).toHaveBeenCalledTimes(2),
    );
    await userEvent.click(
      screen.getByRole("button", { name: "Paint In-Person" }),
    );
    await screen.findByText(
      "Draft saved. Submit when you are ready.",
      {},
      { timeout: 3000 },
    );
    expect(updateParticipant).toHaveBeenCalledTimes(1);

    // A response without a usable version cannot be rejected by version comparison alone.
    await act(async () => {
      finishRefresh({ participant: { ...original, version: undefined } });
    });
    expect(screen.getByTestId("grid-In-Person")).toHaveTextContent("1,0");
  });

  test("refresh reloads the event so a changed starting schedule reaches the brush", async () => {
    const reseeded = participant("mine", member.id, member.displayName, {
      availabilityInperson: [0, 0],
      availabilityVirtual: [0, 0],
      version: 2,
    });
    fetchCurrentParticipant
      .mockResolvedValueOnce({
        participant: participant("mine", member.id, member.displayName, {
          availabilityInperson: [1, 1],
          availabilityVirtual: [1, 1],
        }),
        scheduleDataIncluded: true,
      })
      .mockResolvedValueOnce({
        participant: reseeded,
        scheduleDataIncluded: true,
      });
    const busyStart = { ...baseEvent, startingAvailability: "busy" };
    fetchEvent.mockResolvedValue({ event: busyStart });

    function Harness() {
      const [event, setEvent] = useState({
        ...baseEvent,
        startingAvailability: "available",
      });
      return (
        <EventContext.Provider value={{ event, setEvent, numSlots: 2 }}>
          <ParticipantView />
        </EventContext.Provider>
      );
    }
    render(<Harness />);
    await screen.findByText(`Welcome, ${member.displayName}`);
    let choices = screen.getByRole("group", { name: "Availability status" });
    expect(
      within(choices).getByRole("button", { name: "Busy" }),
    ).toHaveAttribute("aria-pressed", "true");
    expect(
      screen.getByRole("button", { name: "Mark all Available" }),
    ).toBeInTheDocument();

    // The organizer switched the event to a Busy start meanwhile.
    await userEvent.click(screen.getByRole("button", { name: "Refresh" }));
    await waitFor(() =>
      expect(fetchCurrentParticipant).toHaveBeenCalledTimes(2),
    );
    expect(fetchEvent).toHaveBeenCalledWith(baseEvent.code, "token");
    expect(
      await screen.findByRole("button", { name: "Mark all Busy" }),
    ).toBeInTheDocument();
    choices = screen.getByRole("group", { name: "Availability status" });
    expect(
      within(choices).getByRole("button", { name: "Available" }),
    ).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByTestId("grid-In-Person")).toHaveTextContent("0,0");
    expect(
      screen.getByText(
        "Choose a status, then click or drag across the times below.",
      ),
    ).toBeInTheDocument();
  });
});
