/**
 * @jest-environment jsdom
 */

import "@/__tests__/components/response/support/participant-mocks";

import "@testing-library/jest-dom";

import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import EventContext from "@/components/event/EventContext";
import ParticipantView from "@/components/schedule/ParticipantView";
import {
  fetchCurrentParticipant,
  updateParticipant,
} from "@/lib/api/participants";
import {
  resetParticipant,
  participant,
  renderParticipant,
} from "@/__tests__/components/response/support/participant";
import {
  member,
  baseEvent,
  blockedSlots,
  BLOCKED_NOTE,
} from "@/__tests__/components/response/support/availability";

describe("participant workflow", () => {
  beforeEach(resetParticipant);

  test("the brush follows a changed starting level after the event refreshes", async () => {
    fetchCurrentParticipant.mockResolvedValue({
      participant: participant("mine", member.id, member.displayName),
      scheduleDataIncluded: true,
    });

    const view = renderParticipant();
    await screen.findByText(`Welcome, ${member.displayName}`);
    let choices = screen.getByRole("group", { name: "Availability status" });
    expect(
      within(choices).getByRole("button", { name: "Available" }),
    ).toHaveAttribute("aria-pressed", "true");

    const availableStart = { ...baseEvent, startingAvailability: "available" };
    view.rerender(
      <EventContext.Provider value={{ event: availableStart, numSlots: 2 }}>
        <ParticipantView />
      </EventContext.Provider>,
    );
    choices = screen.getByRole("group", { name: "Availability status" });
    expect(
      within(choices).getByRole("button", { name: "Busy" }),
    ).toHaveAttribute("aria-pressed", "true");
    expect(
      screen.getByRole("button", { name: "Mark all Available" }),
    ).toBeInTheDocument();
  });

  test("explains organizer-blocked times and never fills them", async () => {
    fetchCurrentParticipant.mockResolvedValue({
      participant: participant("mine", member.id, member.displayName, {
        availabilityInperson: [0, 0, 0, 0],
        availabilityVirtual: [0, 0, 0, 0],
      }),
      scheduleDataIncluded: true,
    });
    updateParticipant.mockImplementation(async (_code, _id, payload) => ({
      participant: participant("mine", member.id, member.displayName, {
        availabilityInperson: payload.availabilityInperson,
        availabilityVirtual: payload.availabilityVirtual,
        version: 2,
      }),
    }));

    renderParticipant(
      { ...baseEvent, slotGroups: blockedSlots },
      { numSlots: 4 },
    );
    await screen.findByText(`Welcome, ${member.displayName}`);
    expect(screen.getByRole("note")).toHaveTextContent(BLOCKED_NOTE);

    // Both channels of a mixed event fill around the blocked indices.
    await userEvent.click(
      screen.getByRole("button", { name: "Apply Available to all" }),
    );
    expect(screen.getByTestId("grid-In-Person")).toHaveTextContent("1,0,1,0");
    await waitFor(() =>
      expect(updateParticipant).toHaveBeenLastCalledWith(
        baseEvent.code,
        "mine",
        expect.objectContaining({
          availabilityInperson: [1, 0, 1, 0],
          availabilityVirtual: [1, 0, 1, 0],
        }),
        "token",
      ),
    );

    await userEvent.click(
      screen.getByRole("button", { name: "Mark all Busy" }),
    );
    expect(screen.getByTestId("grid-In-Person")).toHaveTextContent("0,0,0,0");
    await waitFor(() =>
      expect(updateParticipant).toHaveBeenLastCalledWith(
        baseEvent.code,
        "mine",
        expect.objectContaining({
          availabilityInperson: [0, 0, 0, 0],
          availabilityVirtual: [0, 0, 0, 0],
        }),
        "token",
      ),
    );
  });

  test("omits the blocked-times note when no slot is blocked", async () => {
    fetchCurrentParticipant.mockResolvedValue({
      participant: participant("mine", member.id, member.displayName),
      scheduleDataIncluded: true,
    });

    renderParticipant();
    await screen.findByText(`Welcome, ${member.displayName}`);
    expect(screen.queryByRole("note")).not.toBeInTheDocument();
    expect(screen.queryByText(BLOCKED_NOTE)).not.toBeInTheDocument();
  });
});
