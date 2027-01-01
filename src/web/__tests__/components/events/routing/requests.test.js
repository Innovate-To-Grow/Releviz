/**
 * @jest-environment jsdom
 */

import { route } from "@/__tests__/components/events/routing/route-mocks";

import "@testing-library/jest-dom";

import { render, screen, waitFor } from "@testing-library/react";
import EventPage from "@/components/event/EventPage";
import { fetchEvent, markInvitationOpened } from "@/lib/api/events";
import { replaceUrl } from "@/lib/shared/navigation";
import {
  resetEventContext,
  auth,
  event,
} from "@/__tests__/components/events/routing/event-context";

describe("event page routing", () => {
  beforeEach(resetEventContext);

  test("does not block event loading on pending invitation telemetry", async () => {
    auth();
    route.searchParams = new URLSearchParams("code=EVENT123&invitation=token");
    window.history.replaceState(
      {},
      "",
      "/event?code=EVENT123&invitation=token",
    );
    markInvitationOpened.mockReturnValue(new Promise(() => {}));
    fetchEvent.mockResolvedValue({ event });

    render(<EventPage />);

    expect(await screen.findByText("Participant workflow")).toBeInTheDocument();
    expect(replaceUrl).toHaveBeenCalledWith("/event?code=EVENT123");
  });

  test("ignores an older event request that settles after a route change", async () => {
    let resolveFirst;
    const firstRequest = new Promise((resolve) => {
      resolveFirst = resolve;
    });
    fetchEvent.mockImplementation((code) =>
      code === "EVENT123"
        ? firstRequest
        : Promise.resolve({
            event: {
              ...event,
              code: "SECOND",
              name: "Second event",
            },
          }),
    );

    const view = render(<EventPage />);
    await waitFor(() =>
      expect(fetchEvent).toHaveBeenCalledWith("EVENT123", "token"),
    );

    route.searchParams = new URLSearchParams("code=SECOND");
    window.history.replaceState({}, "", "/event?code=SECOND");
    view.rerender(<EventPage />);

    expect(await screen.findByText("Second event:SECOND")).toBeInTheDocument();
    resolveFirst({ event });
    await waitFor(() =>
      expect(screen.getByTestId("event-header")).toHaveTextContent(
        "Second event:SECOND",
      ),
    );
  });

  test("cancels a queued event load when the route unmounts immediately", async () => {
    fetchEvent.mockResolvedValue({ event });
    const view = render(<EventPage />);
    view.unmount();
    await Promise.resolve();
    expect(fetchEvent).not.toHaveBeenCalled();
  });
});
