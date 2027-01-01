/**
 * @jest-environment jsdom
 */

import {
  route,
  replace,
} from "@/__tests__/components/events/support/management-mocks";

import "@testing-library/jest-dom";

import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import CreateEvent from "@/components/event/CreateEvent";
import { fetchEvent, updateEvent } from "@/lib/api/events";
import {
  resetOrganizer,
  baseEvent,
} from "@/__tests__/components/events/support/organizer";

describe("organizer event management UI", () => {
  beforeEach(resetOrganizer);

  test("edit form loads values and requires explicit response-reset confirmation", async () => {
    route.searchParams = new URLSearchParams("code=EVENT123");
    fetchEvent.mockResolvedValue({ event: baseEvent });
    // The server sends the current event along with the demand, but that is
    // not a stale version: the form must not offer to "reload" it.
    const resetError = Object.assign(
      new Error("Saved availability would be reset."),
      {
        requiresResponseReset: true,
        participantCount: 2,
        event: baseEvent,
      },
    );
    updateEvent.mockRejectedValueOnce(resetError).mockResolvedValueOnce({
      event: { ...baseEvent, name: "Updated planning", version: 4 },
      responsesReset: 2,
    });

    render(<CreateEvent operation="edit" />);
    expect(
      await screen.findByRole("heading", { name: "Edit event" }),
    ).toBeInTheDocument();
    expect(
      screen.getByText("Advanced options").closest("details"),
    ).toHaveAttribute("open");
    const nameField = screen.getByRole("textbox", { name: "Event Name" });
    expect(nameField).toHaveValue(baseEvent.name);
    fireEvent.change(nameField, { target: { value: "Updated planning" } });
    fireEvent.change(screen.getByLabelText("End Time"), {
      target: { value: "10:30" },
    });
    await userEvent.click(screen.getByRole("button", { name: "Save changes" }));

    expect(
      await screen.findByText("Schedule changes require a response reset"),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        /clear draft and submitted availability for 2 participants/,
      ),
    ).toBeInTheDocument();
    expect(
      screen.queryByText("Saved availability would be reset."),
    ).not.toBeInTheDocument();
    expect(screen.queryByText(/latest saved version/)).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Reload latest event" }),
    ).not.toBeInTheDocument();
    const confirmation = screen.getByLabelText(
      "I understand that participant availability will be reset.",
    );
    // Saving is off until this is ticked, so the keyboard is sent to it.
    expect(confirmation).toHaveFocus();
    const saveButton = screen.getByRole("button", { name: "Save changes" });
    expect(saveButton).toBeDisabled();
    await userEvent.click(confirmation);
    expect(saveButton).not.toBeDisabled();
    await userEvent.click(saveButton);

    await waitFor(() => expect(updateEvent).toHaveBeenCalledTimes(2));
    expect(updateEvent.mock.calls[0][1]).toEqual(
      expect.objectContaining({
        name: "Updated planning",
        endTime: "10:30",
        expectedVersion: baseEvent.version,
        resetResponses: false,
      }),
    );
    expect(updateEvent.mock.calls[1][1].resetResponses).toBe(true);
    expect(replace).toHaveBeenCalledWith("/event?code=EVENT123");
  });

  test("inline edit reuses initial values and reports saves without navigation", async () => {
    const onCancel = jest.fn();
    const onSaved = jest.fn();
    const result = {
      event: { ...baseEvent, name: "Inline update", version: 4 },
      responsesReset: 0,
    };
    updateEvent.mockResolvedValue(result);

    const first = render(
      <CreateEvent
        operation="edit"
        presentation="inline"
        initialEvent={baseEvent}
        onSaved={onSaved}
        onCancel={onCancel}
      />,
    );

    const inlineForm = screen
      .getByRole("button", { name: "Save changes" })
      .closest("form");
    expect(inlineForm).toHaveClass("create-event-form--inline");
    expect(fetchEvent).not.toHaveBeenCalled();
    expect(screen.getByRole("textbox", { name: "Event Name" })).toHaveValue(
      baseEvent.name,
    );
    await userEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(onCancel).toHaveBeenCalledTimes(1);
    expect(replace).not.toHaveBeenCalled();
    first.unmount();

    // The source event carries stored blocks, so the payload assertion below
    // proves the form drops them rather than merely lacking them.
    render(
      <CreateEvent
        operation="edit"
        presentation="inline"
        initialEvent={{ ...baseEvent, blockedSlots: { "weekday:1": [0] } }}
        onSaved={onSaved}
        onCancel={onCancel}
      />,
    );
    await userEvent.click(screen.getByRole("button", { name: "Save changes" }));

    await waitFor(() =>
      expect(updateEvent).toHaveBeenCalledWith(
        baseEvent.code,
        expect.objectContaining({ expectedVersion: baseEvent.version }),
        "token",
      ),
    );
    // Blocked times have their own editor: the form never sends them, so the
    // server keeps (or prunes) the stored blocks.
    expect(updateEvent.mock.calls[0][1]).not.toHaveProperty("blockedSlots");
    expect(onSaved).toHaveBeenCalledWith(result);
    expect(replace).not.toHaveBeenCalled();
  });
});
