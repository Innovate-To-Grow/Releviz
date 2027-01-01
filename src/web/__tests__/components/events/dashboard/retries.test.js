/**
 * @jest-environment jsdom
 */

import "@/__tests__/components/events/support/management-mocks";

import "@testing-library/jest-dom";

import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import DashboardPage from "@/components/dashboard/DashboardPage";
import { fetchDashboardEvents } from "@/lib/api/dashboard";
import { duplicateEvent } from "@/lib/api/events";
import { navigateTo } from "@/lib/shared/navigation";
import {
  resetOrganizer,
  baseEvent,
} from "@/__tests__/components/events/support/organizer";

describe("organizer event management UI", () => {
  beforeEach(resetOrganizer);

  test("dashboard shows the archived panel when every organized event is archived", async () => {
    const archivedEvent = { ...baseEvent, status: "archived" };
    fetchDashboardEvents.mockResolvedValue({
      organized: [archivedEvent],
      participating: [],
    });

    render(<DashboardPage />);
    await screen.findByRole("heading", { name: "My Dashboard" });
    const myEvents = screen.getByRole("region", { name: "My Events (0)" });
    expect(
      within(myEvents).getByRole("heading", { name: "No active events." }),
    ).toBeInTheDocument();
    expect(
      within(myEvents).getByText("Your archived events are listed below."),
    ).toBeInTheDocument();
    expect(
      screen.queryByText("No events organized yet."),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("link", { name: "Create your first event" }),
    ).not.toBeInTheDocument();

    const archived = screen.getByRole("region", { name: "Archived (1)" });
    expect(
      within(archived).getByText(
        "Archived events are read-only. Open one and choose Reactivate event to bring it back, duplicate it to start again, or delete it permanently.",
      ),
    ).toBeInTheDocument();
    const archivedCard = within(archived)
      .getByRole("link", { name: archivedEvent.name })
      .closest("article");
    expect(
      within(archivedCard).queryByRole("button", { name: "Archive" }),
    ).not.toBeInTheDocument();
    expect(
      within(archivedCard).getByRole("button", { name: "Duplicate" }),
    ).toBeInTheDocument();
    expect(
      within(archivedCard).getByRole("button", { name: "Delete" }),
    ).toBeInTheDocument();
  });

  test("dashboard retries duplicate requests with the same key and handles navigation", async () => {
    globalThis.crypto.randomUUID
      .mockReturnValueOnce("stable-duplicate-key")
      .mockReturnValueOnce("unused-key");
    fetchDashboardEvents.mockResolvedValue({
      organized: [baseEvent],
      participating: [],
    });
    duplicateEvent
      .mockRejectedValueOnce(new Error("Network unavailable"))
      .mockResolvedValueOnce({
        event: {
          ...baseEvent,
          code: "RETRYCPY",
          name: "Retry copy",
          status: "active",
        },
      });

    render(<DashboardPage />);
    await screen.findByRole("heading", { name: "My Dashboard" });
    const card = screen
      .getByRole("link", { name: baseEvent.name })
      .closest("article");
    await userEvent.click(
      within(card).getByRole("button", { name: "Duplicate" }),
    );
    expect(await screen.findByText("Network unavailable")).toBeInTheDocument();
    await userEvent.click(
      within(card).getByRole("button", { name: "Duplicate" }),
    );
    await waitFor(() => expect(duplicateEvent).toHaveBeenCalledTimes(2));
    expect(duplicateEvent.mock.calls[0][1].idempotencyKey).toBe(
      "stable-duplicate-key",
    );
    expect(duplicateEvent.mock.calls[1][1].idempotencyKey).toBe(
      "stable-duplicate-key",
    );

    const codeField = screen.getByLabelText("Enter Event Code");
    fireEvent.change(codeField, { target: { value: " A B C " } });
    fireEvent.keyDown(codeField, { key: "Enter" });
    expect(navigateTo).toHaveBeenCalledWith("/event?code=A%20B%20C");
  });
});
