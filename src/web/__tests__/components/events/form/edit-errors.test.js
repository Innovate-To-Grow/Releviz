/**
 * @jest-environment jsdom
 */

import {
  route,
  replace,
} from "@/__tests__/components/events/support/management-mocks";

import "@testing-library/jest-dom";

import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useAuth } from "@/components/auth/AuthContext";
import CreateEvent from "@/components/event/CreateEvent";
import { fetchEvent, updateEvent } from "@/lib/api/events";
import { reloadPage } from "@/lib/shared/navigation";
import {
  resetOrganizer,
  baseEvent,
} from "@/__tests__/components/events/support/organizer";

describe("organizer event management UI", () => {
  beforeEach(resetOrganizer);

  test("edit form exposes conflicts, load errors, and authentication recovery", async () => {
    route.searchParams = new URLSearchParams("code=EVENT123");
    fetchEvent.mockResolvedValueOnce({ event: baseEvent });
    const conflict = Object.assign(new Error("Reload your edits."), {
      event: { ...baseEvent, version: 5 },
    });
    updateEvent.mockRejectedValueOnce(conflict);
    const first = render(<CreateEvent operation="edit" />);
    await screen.findByRole("heading", { name: "Edit event" });
    await userEvent.click(screen.getByRole("button", { name: "Save changes" }));
    const reloadButton = await screen.findByRole("button", {
      name: "Reload latest event",
    });
    expect(reloadButton.closest(".event-form-warning")).toHaveTextContent(
      "The latest saved version is 5.",
    );
    await userEvent.click(reloadButton);
    expect(reloadPage).toHaveBeenCalled();
    first.unmount();

    route.searchParams = new URLSearchParams();
    render(<CreateEvent operation="edit" />);
    expect(
      await screen.findByText("No event code was provided for editing."),
    ).toBeInTheDocument();

    useAuth.mockReturnValue({
      user: null,
      loading: false,
      getToken: jest.fn(),
    });
    render(<CreateEvent operation="edit" />);
    await waitFor(() =>
      expect(replace).toHaveBeenCalledWith("/login?next=%2Fedit%3Fcode%3D"),
    );
  });

  test("edit form rejects non-organizers", async () => {
    route.searchParams = new URLSearchParams("code=EVENT123");
    fetchEvent.mockResolvedValue({
      event: { ...baseEvent, organizerUserId: "another-organizer" },
    });

    render(<CreateEvent operation="edit" />);

    expect(
      await screen.findByText("Only the organizer can edit this event."),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: "Unable to edit event" }),
    ).toBeInTheDocument();
  });
});
