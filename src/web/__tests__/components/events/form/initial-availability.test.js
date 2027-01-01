/**
 * @jest-environment jsdom
 */

import { route } from "@/__tests__/components/events/support/management-mocks";

import "@testing-library/jest-dom";

import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import CreateEvent from "@/components/event/CreateEvent";
import { createEvent, fetchEvent, updateEvent } from "@/lib/api/events";
import {
  resetOrganizer,
  baseEvent,
} from "@/__tests__/components/events/support/organizer";

describe("organizer event management UI", () => {
  beforeEach(resetOrganizer);

  test("create form sends a Busy start when the organizer chooses it", async () => {
    createEvent.mockResolvedValue({
      event: { ...baseEvent, code: "CREATED2" },
    });
    render(<CreateEvent />);
    fireEvent.change(screen.getByRole("textbox", { name: "Event Name" }), {
      target: { value: "Busy start" },
    });
    const startingField = screen.getByLabelText("Participants start as");
    expect(
      within(startingField).getByRole("option", {
        name: "Available (they mark the times that do not work)",
      }),
    ).toHaveValue("available");
    await userEvent.selectOptions(
      startingField,
      "Busy (they mark the times that work)",
    );
    expect(startingField).toHaveValue("busy");
    fireEvent.submit(startingField.closest("form"));

    await waitFor(() => expect(createEvent).toHaveBeenCalled());
    expect(createEvent.mock.calls[0][0]).toEqual(
      expect.objectContaining({
        name: "Busy start",
        startingAvailability: "busy",
      }),
    );
  });

  test("edit form hydrates the starting availability and sends changes to it", async () => {
    route.searchParams = new URLSearchParams("code=EVENT123");
    fetchEvent.mockResolvedValue({
      event: { ...baseEvent, startingAvailability: "busy" },
    });
    updateEvent.mockResolvedValue({
      event: { ...baseEvent, startingAvailability: "available", version: 4 },
      responsesReset: 0,
    });

    render(<CreateEvent operation="edit" />);
    const startingField = await screen.findByLabelText("Participants start as");
    expect(startingField).toHaveValue("busy");
    expect(
      screen.getByText(
        "Changing this updates people who have not started their schedule yet.",
      ),
    ).toBeInTheDocument();
    await userEvent.selectOptions(startingField, "available");
    await userEvent.click(screen.getByRole("button", { name: "Save changes" }));

    await waitFor(() => expect(updateEvent).toHaveBeenCalledTimes(1));
    expect(updateEvent.mock.calls[0][1]).toEqual(
      expect.objectContaining({
        startingAvailability: "available",
        expectedVersion: baseEvent.version,
      }),
    );
  });

  test("inline edit defaults an event without the setting to an Available start", () => {
    render(
      <CreateEvent
        operation="edit"
        presentation="inline"
        initialEvent={baseEvent}
        onSaved={jest.fn()}
        onCancel={jest.fn()}
      />,
    );
    expect(screen.getByLabelText("Participants start as")).toHaveValue(
      "available",
    );
  });
});
