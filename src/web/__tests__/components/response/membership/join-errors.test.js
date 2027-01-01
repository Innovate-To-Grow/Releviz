/**
 * @jest-environment jsdom
 */

import "@/__tests__/components/response/support/participant-mocks";

import "@testing-library/jest-dom";

import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useAuth } from "@/components/auth/AuthContext";
import { joinEvent } from "@/lib/api/participants";
import {
  resetParticipant,
  renderParticipant,
} from "@/__tests__/components/response/support/participant";
import {
  member,
  baseEvent,
} from "@/__tests__/components/response/support/availability";

describe("participant workflow", () => {
  beforeEach(resetParticipant);

  test("reports a failed manual join", async () => {
    joinEvent.mockRejectedValue(new Error("Membership expired"));

    renderParticipant();

    expect(
      await screen.findByRole("heading", { name: "Join Event" }),
    ).toBeInTheDocument();
    await userEvent.click(
      screen.getByRole("button", { name: `Join as ${member.displayName}` }),
    );
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Failed to join: Membership expired",
    );
  });

  test("does not auto-join when an event is no longer accepting responses", async () => {
    const consumeRespondIntent = jest.fn();

    renderParticipant(
      { ...baseEvent, status: "closed" },
      { respondIntent: true, consumeRespondIntent },
    );

    expect(
      await screen.findByText("This event is no longer accepting responses."),
    ).toBeInTheDocument();
    expect(joinEvent).not.toHaveBeenCalled();
    expect(consumeRespondIntent).toHaveBeenCalledTimes(1);
  });

  test("explains when the token for an automatic join cannot be obtained", async () => {
    const consumeRespondIntent = jest.fn();
    useAuth.mockReturnValue({
      user: member,
      loading: false,
      getToken: jest.fn().mockRejectedValue(new Error("Session expired")),
    });
    renderParticipant(baseEvent, {
      respondIntent: true,
      consumeRespondIntent,
    });
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "We couldn't start your response: Session expired",
    );
    expect(joinEvent).not.toHaveBeenCalled();
    expect(consumeRespondIntent).toHaveBeenCalledTimes(1);
  });
});
