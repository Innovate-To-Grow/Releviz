/**
 * @jest-environment jsdom
 */

import { route } from "@/__tests__/components/events/routing/route-mocks";

import "@testing-library/jest-dom";

import { render, screen, waitFor } from "@testing-library/react";
import EventPage from "@/components/event/EventPage";
import { fetchEvent } from "@/lib/api/events";
import { navigateTo } from "@/lib/shared/navigation";
import {
  resetEventContext,
  auth,
} from "@/__tests__/components/events/routing/event-context";

describe("event page routing", () => {
  beforeEach(resetEventContext);

  test("redirects unauthenticated users without retaining invitation credentials", async () => {
    auth({ user: null });

    render(<EventPage />);

    await waitFor(() =>
      expect(navigateTo).toHaveBeenCalledWith(
        "/login?next=%2Fevent%3Fcode%3DEVENT123",
      ),
    );
    expect(fetchEvent).not.toHaveBeenCalled();
  });

  test("requires profile completion before loading a direct event link", async () => {
    auth({ requiresProfileCompletion: true });

    render(<EventPage />);

    await waitFor(() =>
      expect(navigateTo).toHaveBeenCalledWith(
        "/settings?complete_profile=1&next=%2Fevent%3Fcode%3DEVENT123",
      ),
    );
    expect(fetchEvent).not.toHaveBeenCalled();
  });

  test("shows missing-code and API error states", async () => {
    route.searchParams = new URLSearchParams();
    const missing = render(<EventPage />);
    expect(
      await screen.findByRole("heading", { name: "Event Not Found" }),
    ).toBeInTheDocument();
    expect(screen.getByText("No event code in URL")).toBeInTheDocument();
    missing.unmount();

    route.searchParams = new URLSearchParams("code=UNKNOWN");
    fetchEvent.mockRejectedValue(new Error("Access denied"));
    render(<EventPage />);
    expect(await screen.findByText("Access denied")).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: "Create New Event" }),
    ).toHaveAttribute("href", "/create");
  });

  test("keeps loading while authentication is pending", () => {
    auth({ loading: true });
    render(<EventPage />);
    expect(screen.getByText("Loading event...")).toBeInTheDocument();
  });
});
