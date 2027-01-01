/**
 * @jest-environment jsdom
 */

import "@/__tests__/components/events/support/management-mocks";

import "@testing-library/jest-dom";

import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useAuth } from "@/components/auth/AuthContext";
import DashboardPage from "@/components/dashboard/DashboardPage";
import { fetchDashboardEvents } from "@/lib/api/dashboard";
import { deleteEvent, updateEventLifecycle } from "@/lib/api/events";
import { navigateTo } from "@/lib/shared/navigation";
import {
  resetOrganizer,
  baseEvent,
} from "@/__tests__/components/events/support/organizer";

describe("organizer event management UI", () => {
  beforeEach(resetOrganizer);

  test("dashboard reports archive and delete failures and blocks editing a finalized event", async () => {
    const finalizedEvent = {
      ...baseEvent,
      code: "FINAL1",
      name: "Finalized planning",
      status: "finalized",
      finalMeeting: {
        startsAt: "2026-09-21T09:00:00Z",
        endsAt: "2026-09-21T10:00:00Z",
        active: true,
      },
    };
    fetchDashboardEvents.mockResolvedValue({
      organized: [baseEvent, finalizedEvent],
      participating: [],
    });
    updateEventLifecycle.mockRejectedValueOnce(new Error("Archive refused"));
    deleteEvent.mockRejectedValueOnce(
      Object.assign(new Error("Delete refused"), {
        event: { ...baseEvent, version: 9 },
      }),
    );
    render(<DashboardPage />);
    await screen.findByRole("heading", { name: "My Dashboard" });
    const card = screen
      .getByRole("link", { name: baseEvent.name })
      .closest("article");
    await userEvent.click(
      within(card).getByRole("button", { name: "Archive" }),
    );
    await userEvent.click(
      within(
        await screen.findByRole("dialog", { name: "Archive this event?" }),
      ).getByRole("button", { name: "Archive event" }),
    );
    expect(await screen.findByText("Archive refused")).toBeInTheDocument();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();

    await userEvent.click(within(card).getByRole("button", { name: "Delete" }));
    await userEvent.type(
      screen.getByLabelText("Event code confirmation"),
      baseEvent.code,
    );
    await userEvent.click(
      screen.getByRole("button", { name: "Delete event permanently" }),
    );
    expect(await screen.findByText("Delete refused")).toBeInTheDocument();
    await waitFor(() =>
      expect(deleteEvent).toHaveBeenCalledWith(
        baseEvent.code,
        expect.objectContaining({ confirmation: baseEvent.code }),
        "token",
      ),
    );

    const finalizedCard = screen
      .getByRole("link", { name: finalizedEvent.name })
      .closest("article");
    const edit = within(finalizedCard).getByRole("link", { name: "Edit" });
    expect(edit).toHaveAttribute("aria-disabled", "true");
    const click = new MouseEvent("click", { bubbles: true, cancelable: true });
    edit.dispatchEvent(click);
    expect(click.defaultPrevented).toBe(true);

    // A finalized event can be archived; its confirmed meeting stays.
    await userEvent.click(
      within(finalizedCard).getByRole("button", { name: "Archive" }),
    );
    expect(
      await screen.findByRole("dialog", { name: "Archive this event?" }),
    ).toHaveTextContent(
      "The confirmed meeting stays as it is and nobody is emailed.",
    );
  });

  test("dashboard reports load failures and redirects unauthenticated users", async () => {
    fetchDashboardEvents.mockRejectedValueOnce(new Error("offline"));
    const first = render(<DashboardPage />);
    expect(
      await screen.findByText(
        "Failed to load your events. Please refresh and try again.",
      ),
    ).toBeInTheDocument();
    expect(screen.getByText("No events organized yet.")).toBeInTheDocument();
    first.unmount();

    useAuth.mockReturnValue({
      user: null,
      loading: false,
      getToken: jest.fn(),
    });
    render(<DashboardPage />);
    expect(navigateTo).toHaveBeenCalledWith("/login?next=/dashboard");
  });
});
