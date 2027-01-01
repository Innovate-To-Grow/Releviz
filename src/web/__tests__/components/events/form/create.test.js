/**
 * @jest-environment jsdom
 */

import { replace } from "@/__tests__/components/events/support/management-mocks";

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
import { createEvent } from "@/lib/api/events";
import {
  resetOrganizer,
  baseEvent,
} from "@/__tests__/components/events/support/organizer";

describe("organizer event management UI", () => {
  beforeEach(resetOrganizer);

  test("create form validates and submits a keyboard-friendly form", async () => {
    createEvent.mockResolvedValue({
      event: { ...baseEvent, code: "CREATED1" },
    });
    render(<CreateEvent />);
    expect(
      screen.getByRole("heading", { name: "Schedule" }),
    ).toBeInTheDocument();
    const createButton = screen.getByRole("button", { name: "Create Event" });
    const createForm = createButton.closest("form");
    expect(createForm).toHaveClass("create-event-form");
    expect(createForm).not.toHaveClass("md-card");
    expect(createForm.closest("main")).toHaveClass("create-event-shell");
    expect(
      screen.getByRole("heading", { name: "Meeting & access" }),
    ).toBeInTheDocument();
    const advancedOptions = screen
      .getByText("Advanced options")
      .closest("details");
    expect(advancedOptions).not.toHaveAttribute("open");

    const locationField = screen.getByLabelText("Location / Address");
    const timezoneField = screen.getByLabelText("Event timezone");
    const meetingDurationField = screen.getByLabelText("Meeting Duration");
    const accessField = screen.getByLabelText("Event Access");
    const startingField = screen.getByLabelText("Participants start as");
    expect(screen.getByRole("button", { name: "In-Person" })).toBeVisible();
    expect(locationField).toBeVisible();
    expect(timezoneField).toBeVisible();
    expect(meetingDurationField).toBeVisible();
    expect(accessField).toBeVisible();
    expect(startingField).toBeVisible();
    expect(startingField).toHaveValue("available");
    expect(
      screen.getByText(
        "Participants paint over the times to change. Starting Available means they mark the times that do not work.",
      ),
    ).toBeInTheDocument();
    expect(advancedOptions).not.toContainElement(locationField);
    expect(advancedOptions).not.toContainElement(timezoneField);
    expect(advancedOptions).not.toContainElement(meetingDurationField);
    expect(advancedOptions).not.toContainElement(accessField);
    expect(advancedOptions).not.toContainElement(startingField);

    // The deadline decides when people stop being able to respond, so it sits
    // with who can join rather than behind Advanced options.
    const deadlineField = screen.getByLabelText("Response Deadline");
    expect(deadlineField).toBeVisible();
    expect(deadlineField).toHaveValue("");
    expect(advancedOptions).not.toContainElement(deadlineField);
    expect(deadlineField).toHaveAccessibleDescription(
      `Optional. People can't respond after this time; without one, responses stay open until you close them. Uses the event timezone (${timezoneField.value}).`,
    );

    expect(advancedOptions).toContainElement(
      screen.getByLabelText("Slot Duration"),
    );
    // Participants only ever see their own calendar, so there is no
    // visibility setting to expose.
    expect(screen.queryByLabelText("Participant View")).not.toBeInTheDocument();
    expect(advancedOptions).toContainElement(
      screen.getByLabelText("Reminder Hours Before Deadline"),
    );
    expect(
      screen.getByText(/Automatic reminders go out before the response/),
    ).toBeInTheDocument();
    await userEvent.click(screen.getByText("Advanced options"));
    expect(advancedOptions).toHaveAttribute("open");
    expect(
      screen.getByRole("heading", { name: "Fine tuning" }),
    ).toBeInTheDocument();
    await userEvent.click(createButton);
    const nameError = await screen.findByText("Event name is required");
    expect(nameError).toHaveClass("create-event-field-error");
    expect(nameError.closest('[data-error-field="eventName"]')).not.toBeNull();

    const nameField = screen.getByRole("textbox", { name: "Event Name" });
    expect(nameField).toHaveAttribute("aria-invalid", "true");
    expect(nameField.parentElement).toContainElement(nameError);
    fireEvent.change(nameField, { target: { value: "Created event" } });
    expect(
      screen.queryByText("Event name is required"),
    ).not.toBeInTheDocument();
    await userEvent.click(
      screen.getByRole("button", { name: "Specific Dates" }),
    );
    fireEvent.change(screen.getByLabelText("Specific event date"), {
      target: { value: "2026-08-21" },
    });
    await userEvent.click(screen.getByRole("button", { name: "Add date" }));
    expect(screen.getByText("2026-08-21")).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Event Access"), {
      target: { value: "open_link" },
    });
    const timezoneSelect = screen.getByLabelText("Event timezone");
    expect(timezoneSelect.tagName).toBe("SELECT");
    expect(
      within(timezoneSelect).getByText("America/Los_Angeles"),
    ).toBeInTheDocument();
    fireEvent.change(timezoneSelect, {
      target: { value: "America/Los_Angeles" },
    });
    fireEvent.change(screen.getByLabelText("Meeting Duration"), {
      target: { value: "60" },
    });
    fireEvent.submit(createForm);
    await waitFor(() => expect(createEvent).toHaveBeenCalled());
    expect(createEvent.mock.calls[0][0]).toEqual(
      expect.objectContaining({
        name: "Created event",
        startTime: "09:00",
        endTime: "17:00",
        slotMinutes: 30,
        accessMode: "open_link",
        startingAvailability: "available",
        timezone: "America/Los_Angeles",
        meetingDurationMinutes: 60,
        daySelectionType: "specific_dates",
        specificDates: ["2026-08-21"],
        status: "active",
      }),
    );
    expect(createEvent.mock.calls[0][0]).not.toHaveProperty("blockedSlots");
    expect(replace).toHaveBeenCalledWith("/event?code=CREATED1");
  });
});
