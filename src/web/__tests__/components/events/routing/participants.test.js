/**
 * @jest-environment jsdom
 */

import { route } from "@/__tests__/components/events/routing/route-mocks";

import "@testing-library/jest-dom";

import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import EventPage from "@/components/event/EventPage";
import { fetchEvent, markInvitationOpened } from "@/lib/api/events";
import { replaceUrl } from "@/lib/shared/navigation";
import {
  resetEventContext,
  event,
  user,
} from "@/__tests__/components/events/routing/event-context";

describe("event page routing", () => {
  beforeEach(resetEventContext);

  test("loads a participant event with the authenticated API", async () => {
    fetchEvent.mockResolvedValue({ event });

    render(<EventPage />);

    expect(await screen.findByText("Participant workflow")).toBeInTheDocument();
    expect(screen.getByTestId("event-header")).toHaveTextContent(
      "Planning session:EVENT123",
    );
    expect(screen.getByTestId("event-header")).toHaveAttribute(
      "data-organizer",
      "false",
    );
    expect(fetchEvent).toHaveBeenCalledWith("EVENT123", "token");
  });

  test("passes and consumes a one-time response intent", async () => {
    route.searchParams = new URLSearchParams("code=EVENT123&respond=1");
    window.history.replaceState(
      {},
      "",
      "/event?code=EVENT123&respond=1#availability",
    );
    fetchEvent.mockResolvedValue({ event });

    render(<EventPage />);

    expect(await screen.findByTestId("participant-workflow")).toHaveAttribute(
      "data-respond-intent",
      "true",
    );
    await userEvent.click(
      screen.getByRole("button", { name: "Consume response intent" }),
    );

    await waitFor(() =>
      expect(screen.getByTestId("participant-workflow")).toHaveAttribute(
        "data-respond-intent",
        "false",
      ),
    );
    expect(replaceUrl).toHaveBeenCalledWith(
      "/event?code=EVENT123#availability",
    );
  });

  test("clears a response intent when the current user is the organizer", async () => {
    route.searchParams = new URLSearchParams("code=EVENT123&respond=1");
    window.history.replaceState({}, "", "/event?code=EVENT123&respond=1");
    fetchEvent.mockResolvedValue({
      event: { ...event, organizerUserId: user.id },
    });

    render(<EventPage />);

    expect(await screen.findByText("Organizer workflow")).toBeInTheDocument();
    await waitFor(() =>
      expect(replaceUrl).toHaveBeenCalledWith("/event?code=EVENT123"),
    );
  });

  test("marks an invitation opened, removes the capability token, and loads organizer tools", async () => {
    route.searchParams = new URLSearchParams(
      "code=EVENT123&invitation=private-token",
    );
    window.history.replaceState(
      {},
      "",
      "/event?code=EVENT123&invitation=private-token#availability",
    );
    markInvitationOpened.mockRejectedValue(new Error("tracking unavailable"));
    fetchEvent.mockResolvedValue({
      event: { ...event, organizerUserId: user.id },
    });

    render(<EventPage />);

    expect(await screen.findByText("Organizer workflow")).toBeInTheDocument();
    expect(screen.getByTestId("event-header")).toHaveAttribute(
      "data-organizer",
      "true",
    );
    expect(markInvitationOpened).toHaveBeenCalledWith(
      "EVENT123",
      "private-token",
    );
    expect(replaceUrl).toHaveBeenCalledWith(
      "/event?code=EVENT123#availability",
    );
  });
});
