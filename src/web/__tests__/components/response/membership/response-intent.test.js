/**
 * @jest-environment jsdom
 */

import "@/__tests__/components/response/support/participant-mocks";

import "@testing-library/jest-dom";

import { act, screen } from "@testing-library/react";
import { fetchCurrentParticipant, joinEvent } from "@/lib/api/participants";
import {
  resetParticipant,
  renderParticipant,
  participant,
} from "@/__tests__/components/response/support/participant";
import {
  baseEvent,
  member,
} from "@/__tests__/components/response/support/availability";

describe("participant workflow", () => {
  beforeEach(resetParticipant);

  test("a participant can join when the host supplies no intent callback", async () => {
    renderParticipant(baseEvent, { respondIntent: true });
    expect(
      await screen.findByText(`Welcome, ${member.displayName}`),
    ).toBeInTheDocument();
    expect(joinEvent).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  test("a response intent joins a new participant exactly once", async () => {
    const consumeRespondIntent = jest.fn();

    renderParticipant(baseEvent, {
      respondIntent: true,
      consumeRespondIntent,
    });

    expect(
      await screen.findByText(`Welcome, ${member.displayName}`),
    ).toBeInTheDocument();
    expect(fetchCurrentParticipant).toHaveBeenCalledTimes(1);
    expect(joinEvent).toHaveBeenCalledTimes(1);
    expect(joinEvent).toHaveBeenCalledWith(baseEvent.code, "token");
    expect(consumeRespondIntent).toHaveBeenCalledTimes(1);

    await act(async () => {});
    expect(joinEvent).toHaveBeenCalledTimes(1);
  });

  test("a response intent resumes an existing participant without joining again", async () => {
    const consumeRespondIntent = jest.fn();
    fetchCurrentParticipant.mockResolvedValue({
      participant: participant("mine", member.id, member.displayName),
      scheduleDataIncluded: true,
    });

    renderParticipant(baseEvent, {
      respondIntent: true,
      consumeRespondIntent,
    });

    expect(
      await screen.findByText(`Welcome, ${member.displayName}`),
    ).toBeInTheDocument();
    expect(joinEvent).not.toHaveBeenCalled();
    expect(consumeRespondIntent).toHaveBeenCalledTimes(1);
  });

  test("a failed automatic join is not retried and leaves the manual action available", async () => {
    const consumeRespondIntent = jest.fn();
    joinEvent.mockRejectedValue(new Error("Invitation required"));

    renderParticipant(baseEvent, {
      respondIntent: true,
      consumeRespondIntent,
    });

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "We couldn't start your response: Invitation required",
    );
    expect(
      screen.getByRole("button", { name: `Join as ${member.displayName}` }),
    ).toBeInTheDocument();
    expect(joinEvent).toHaveBeenCalledTimes(1);
    expect(consumeRespondIntent).toHaveBeenCalledTimes(1);

    await act(async () => {});
    expect(joinEvent).toHaveBeenCalledTimes(1);
  });
});
