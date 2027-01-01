/**
 * @jest-environment jsdom
 */

import "@/__tests__/components/events/support/management-mocks";

import "@testing-library/jest-dom";

import { fireEvent, render, screen } from "@testing-library/react";
import CreateEvent from "@/components/event/CreateEvent";
import { resetOrganizer } from "@/__tests__/components/events/support/organizer";

describe("organizer event management UI", () => {
  beforeEach(resetOrganizer);

  test("keeps common validation visible without opening advanced options", async () => {
    render(<CreateEvent />);
    const advancedOptions = screen
      .getByText("Advanced options")
      .closest("details");
    const nameField = screen.getByRole("textbox", { name: "Event Name" });
    const meetingDuration = screen.getByLabelText("Meeting Duration");

    expect(advancedOptions).not.toHaveAttribute("open");
    fireEvent.change(nameField, { target: { value: "Duration validation" } });
    fireEvent.change(meetingDuration, { target: { value: "20" } });
    fireEvent.submit(
      screen.getByRole("button", { name: "Create Event" }).closest("form"),
    );

    expect(advancedOptions).not.toHaveAttribute("open");
    const durationError = await screen.findByText(
      "Meeting duration must be 15–480 minutes and align to 30-minute slots",
    );
    expect(
      durationError.closest('[data-error-field="meetingDuration"]'),
    ).toContainElement(meetingDuration);
    expect(meetingDuration).toHaveAttribute("aria-invalid", "true");
    expect(
      document.querySelector(".create-event-feedback .create-event-error"),
    ).not.toBeInTheDocument();
  });

  test("opens advanced options and places advanced validation beside its field", async () => {
    render(<CreateEvent />);
    const advancedOptions = screen
      .getByText("Advanced options")
      .closest("details");
    const nameField = screen.getByRole("textbox", { name: "Event Name" });
    const reminderHours = screen.getByLabelText(
      "Reminder Hours Before Deadline",
    );

    expect(advancedOptions).not.toHaveAttribute("open");
    fireEvent.change(nameField, { target: { value: "Reminder validation" } });
    fireEvent.change(reminderHours, { target: { value: "721" } });
    fireEvent.submit(
      screen.getByRole("button", { name: "Create Event" }).closest("form"),
    );

    expect(advancedOptions).toHaveAttribute("open");
    const reminderError = await screen.findByText(
      "Reminder timing must be between 0 and 720 hours",
    );
    expect(
      reminderError.closest('[data-error-field="reminderHours"]'),
    ).toContainElement(reminderHours);
    expect(reminderHours).toHaveAttribute("aria-invalid", "true");
    expect(
      document.querySelector(".create-event-feedback .create-event-error"),
    ).not.toBeInTheDocument();
  });
});
