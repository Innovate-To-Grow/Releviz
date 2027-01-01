/**
 * @jest-environment jsdom
 */

import "@/__tests__/components/response/support/participant-mocks";

import "@testing-library/jest-dom";

import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { fetchCurrentParticipant } from "@/lib/api/participants";
import { fetchEventResults } from "@/lib/api/events";
import {
  resetParticipant,
  participant,
  renderParticipant,
  auth,
} from "@/__tests__/components/response/support/participant";
import {
  member,
  sharedResults,
  baseEvent,
} from "@/__tests__/components/response/support/availability";

describe("participant workflow", () => {
  beforeEach(resetParticipant);

  test("never shows group availability to a participant and locks changes after finalization", async () => {
    fetchCurrentParticipant.mockResolvedValue({
      participant: participant("mine", member.id, member.displayName, {
        submitted: true,
        availabilityInperson: [1, 0],
        availabilityVirtual: [0, 1],
      }),
      scheduleDataIncluded: true,
    });
    fetchEventResults.mockResolvedValue({
      status: "fresh",
      requestedRevision: 4,
      computedRevision: 4,
      generatedAt: "2026-08-18T08:00:00Z",
      results: sharedResults,
    });

    // Even an event configured for realtime sharing shows only the person's
    // own calendar: group availability is the organizer's view.
    const view = renderParticipant({
      ...baseEvent,
      participantViewPermission: "realtime",
    });
    await waitFor(() => expect(fetchCurrentParticipant).toHaveBeenCalled());
    expect(
      screen.getByRole("heading", { name: "Mark times as" }),
    ).toBeInTheDocument();
    expect(fetchEventResults).not.toHaveBeenCalled();
    expect(
      screen.queryByRole("heading", { name: /group availability/i }),
    ).not.toBeInTheDocument();
    expect(screen.queryByText(/submitted response/)).not.toBeInTheDocument();
    expect(
      screen.queryByRole("heading", { name: "Individual Schedules" }),
    ).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Refresh" }));
    await waitFor(() =>
      expect(fetchCurrentParticipant).toHaveBeenCalledTimes(2),
    );
    expect(fetchEventResults).not.toHaveBeenCalled();
    view.unmount();

    renderParticipant({ ...baseEvent, status: "finalized" });
    expect(
      await screen.findByText(
        "Responses are locked while this event is finalized.",
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Update Availability" }),
    ).toBeDisabled();
  });

  test("renders loading and own-only empty-result semantics", async () => {
    auth(null, true);
    const loading = renderParticipant();
    expect(screen.getByText("Loading...")).toBeInTheDocument();
    loading.unmount();

    auth();
    fetchCurrentParticipant.mockResolvedValue({
      participant: participant("mine", member.id, member.displayName, {
        submitted: true,
      }),
      scheduleDataIncluded: true,
    });
    fetchEventResults.mockRejectedValue(new Error("Not authorized"));
    renderParticipant({ ...baseEvent, participantViewPermission: "own_only" });
    await waitFor(() => expect(fetchCurrentParticipant).toHaveBeenCalled());
    expect(fetchEventResults).not.toHaveBeenCalled();
    expect(
      screen.getByText(
        "Choose a status, then click or drag across the times below.",
      ),
    ).toBeInTheDocument();
    expect(screen.queryByText("Group Availability")).not.toBeInTheDocument();
  });
});
