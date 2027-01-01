/**
 * @jest-environment jsdom
 */

import "@/__tests__/components/events/support/management-mocks";

import "@testing-library/jest-dom";

import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import DashboardPage from "@/components/dashboard/DashboardPage";
import { fetchDashboardEvents } from "@/lib/api/dashboard";
import {
  deleteEvent,
  duplicateEvent,
  updateEventLifecycle,
} from "@/lib/api/events";
import {
  resetOrganizer,
  baseEvent,
} from "@/__tests__/components/events/support/organizer";

describe("organizer event management UI", () => {
  beforeEach(resetOrganizer);

  test("dashboard duplicates, archives, and confirms deletion", async () => {
    const participantEvent = {
      ...baseEvent,
      code: "JOINED01",
      name: "Joined event",
      organizerUserId: "someone-else",
    };
    const duplicate = {
      ...baseEvent,
      code: "COPY0001",
      name: "Planning session (copy)",
      status: "active",
      version: 1,
      responseDeadline: null,
    };
    fetchDashboardEvents.mockResolvedValue({
      organized: [baseEvent],
      participating: [participantEvent],
    });
    duplicateEvent.mockResolvedValue({ event: duplicate, idempotent: false });
    updateEventLifecycle.mockResolvedValue({
      event: { ...baseEvent, status: "archived", version: 4 },
    });
    deleteEvent.mockResolvedValue({
      deletedCode: duplicate.code,
      idempotent: false,
    });

    render(<DashboardPage />);
    expect(
      await screen.findByRole("heading", { name: "My Dashboard" }),
    ).toBeInTheDocument();
    expect(screen.getByText("Events I Participate In (1)")).toBeInTheDocument();

    const sourceCard = screen
      .getByRole("link", { name: baseEvent.name })
      .closest("article");
    await userEvent.click(
      within(sourceCard).getByRole("button", { name: "Duplicate" }),
    );
    await waitFor(() =>
      expect(duplicateEvent).toHaveBeenCalledWith(
        baseEvent.code,
        {
          expectedVersion: baseEvent.version,
          idempotencyKey: "request-key",
        },
        "token",
      ),
    );
    expect(
      await screen.findByRole("link", { name: duplicate.name }),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        "Planning session was duplicated as a new active event.",
      ),
    ).toBeInTheDocument();

    // Archiving is put to the organizer first; declining changes nothing.
    await userEvent.click(
      within(sourceCard).getByRole("button", { name: "Archive" }),
    );
    let archiveDialog = await screen.findByRole("dialog", {
      name: "Archive this event?",
    });
    expect(archiveDialog).toHaveTextContent(
      "The event becomes read-only and moves to Archived on your dashboard.",
    );
    await userEvent.click(
      within(archiveDialog).getByRole("button", { name: "Cancel" }),
    );
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(updateEventLifecycle).not.toHaveBeenCalled();

    await userEvent.click(
      within(sourceCard).getByRole("button", { name: "Archive" }),
    );
    archiveDialog = await screen.findByRole("dialog", {
      name: "Archive this event?",
    });
    await userEvent.click(
      within(archiveDialog).getByRole("button", { name: "Archive event" }),
    );
    await waitFor(() =>
      expect(updateEventLifecycle).toHaveBeenCalledWith(
        baseEvent.code,
        {
          status: "archived",
          expectedVersion: baseEvent.version,
          responseDeadline: baseEvent.responseDeadline,
        },
        "token",
      ),
    );
    expect(
      await screen.findByText("Planning session was archived."),
    ).toBeInTheDocument();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    const archivedCard = screen
      .getByRole("link", { name: baseEvent.name })
      .closest("article");
    expect(
      within(archivedCard).queryByRole("button", { name: "Archive" }),
    ).not.toBeInTheDocument();
    expect(
      within(archivedCard).getByRole("link", { name: "Edit" }),
    ).toHaveAttribute("aria-disabled", "true");
    expect(
      screen.getByRole("heading", { name: "My Events (1)" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: "Archived (1)" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("region", { name: /Archived \(1\)/ }),
    ).toContainElement(archivedCard);
    expect(
      screen.getByRole("region", { name: /My Events \(1\)/ }),
    ).not.toContainElement(archivedCard);
    expect(
      within(archivedCard).getByRole("button", { name: "Duplicate" }),
    ).toBeInTheDocument();
    expect(
      within(archivedCard).getByRole("button", { name: "Delete" }),
    ).toBeInTheDocument();

    const duplicateCard = screen
      .getByRole("link", { name: duplicate.name })
      .closest("article");
    await userEvent.click(
      within(duplicateCard).getByRole("button", { name: "Delete" }),
    );
    const confirmation = screen.getByLabelText("Event code confirmation");
    const deleteButton = screen.getByRole("button", {
      name: "Delete event permanently",
    });
    expect(deleteButton).toBeDisabled();
    await userEvent.type(confirmation, "WRONG");
    expect(
      screen.getByText("Type the event code exactly to confirm deletion"),
    ).toBeVisible();
    expect(confirmation).toHaveAttribute("aria-invalid", "true");
    expect(deleteButton).toBeDisabled();
    await userEvent.clear(confirmation);
    await userEvent.type(confirmation, duplicate.code);
    expect(
      screen.queryByText("Type the event code exactly to confirm deletion"),
    ).not.toBeInTheDocument();
    expect(confirmation).not.toHaveAttribute("aria-invalid");
    expect(deleteButton).not.toBeDisabled();
    await userEvent.click(deleteButton);
    await waitFor(() =>
      expect(deleteEvent).toHaveBeenCalledWith(
        duplicate.code,
        {
          expectedVersion: duplicate.version,
          idempotencyKey: "request-key",
          confirmation: duplicate.code,
        },
        "token",
      ),
    );
    expect(
      await screen.findByText(
        "Planning session (copy) was permanently deleted.",
      ),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("link", { name: duplicate.name }),
    ).not.toBeInTheDocument();
  });
});
