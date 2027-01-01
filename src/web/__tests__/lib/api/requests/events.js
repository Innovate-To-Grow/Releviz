import { fetchDashboardEvents } from "@/lib/api/dashboard";
import {
  confirmFinalMeeting,
  createEvent,
  deleteEvent,
  duplicateEvent,
  fetchEvent,
  fetchEventActivity,
  fetchEventResults,
  fetchFinalization,
  previewFinalMeeting,
  updateEvent,
  updateEventLifecycle,
} from "@/lib/api/events";

export async function exerciseEventApi() {
  await fetchDashboardEvents("tok");
  await createEvent({ name: "Minimal" }, "tok");
  await createEvent(
    {
      name: "Plan",
      startTime: "09:15",
      endTime: "10:15",
      slotMinutes: 15,
      days: [1],
      mode: "mixed",
      location: "Room",
      participantViewPermission: "all_after_submit",
      daySelectionType: "specific_dates",
      specificDates: ["2026-07-08"],
      responseDeadline: "2026-07-08T12:00:00.000Z",
      timezone: "America/Los_Angeles",
      remindersEnabled: false,
      reminderHoursBefore: 12,
      startingAvailability: "busy",
    },
    "tok",
  );
  await fetchEvent("ABC 123", "tok");
  await updateEvent(
    "ABC 123",
    {
      name: "Updated",
      expectedVersion: 3,
      resetResponses: true,
    },
    "tok",
  );
  await duplicateEvent(
    "ABC 123",
    {
      expectedVersion: 3,
      idempotencyKey: "duplicate-key",
    },
    "tok",
  );
  await deleteEvent(
    "ABC 123",
    {
      expectedVersion: 3,
      idempotencyKey: "delete-key",
      confirmation: "ABC 123",
    },
    "tok",
  );
  await fetchEventResults("ABC 123", "tok");
  await fetchEventActivity("ABC 123", "tok");
  await previewFinalMeeting(
    "ABC 123",
    {
      startsAt: "2026-07-20T16:00:00.000Z",
      endsAt: "2026-07-20T17:00:00.000Z",
      channel: "inperson",
    },
    "tok",
  );
  await confirmFinalMeeting(
    "ABC 123",
    {
      startsAt: "2026-07-20T16:00:00.000Z",
      endsAt: "2026-07-20T17:00:00.000Z",
      channel: "inperson",
      expectedVersion: 2,
      idempotencyKey: "key",
    },
    "tok",
  );
  await fetchFinalization("ABC 123", "tok");
  await updateEventLifecycle(
    "ABC 123",
    {
      status: "closed",
      expectedVersion: 2,
      responseDeadline: "2026-07-09T12:00:00.000Z",
    },
    "tok",
  );
}

export function expectEventCreation(urls) {
  expect(urls).toContain("/dashboard/events");
  expect(urls).toContain("/events?code=ABC%20123");
  expect(urls).toContain("/events/duplicate?code=ABC%20123");
  expect(global.fetch).toHaveBeenCalledWith(
    "/events",
    expect.objectContaining({
      method: "POST",
      body: JSON.stringify({
        name: "Minimal",
        accessMode: "invite_only",
        startingAvailability: "available",
        meetingDurationMinutes: 30,
        status: "active",
      }),
    }),
  );
  // Phone and the organizer-managed flag default to "" / false.
  expect(global.fetch).toHaveBeenCalledWith(
    "/events",
    expect.objectContaining({
      method: "POST",
      body: expect.stringContaining('"startingAvailability":"busy"'),
    }),
  );
}

export function expectEventChanges(urls) {
  expect(global.fetch).toHaveBeenCalledWith(
    "/events?code=ABC%20123",
    expect.objectContaining({
      method: "PUT",
      body: JSON.stringify({
        name: "Updated",
        expectedVersion: 3,
        resetResponses: true,
      }),
    }),
  );
  expect(global.fetch).toHaveBeenCalledWith(
    "/events/duplicate?code=ABC%20123",
    expect.objectContaining({
      method: "POST",
      body: JSON.stringify({
        expectedVersion: 3,
        idempotencyKey: "duplicate-key",
      }),
    }),
  );
  expect(global.fetch).toHaveBeenCalledWith(
    "/events?code=ABC%20123",
    expect.objectContaining({
      method: "DELETE",
      body: JSON.stringify({
        expectedVersion: 3,
        idempotencyKey: "delete-key",
        confirmation: "ABC 123",
      }),
    }),
  );
  expect(urls).toContain("/events/results?code=ABC%20123");
  expect(urls).toContain("/events/activity?code=ABC%20123");
  expect(urls).toContain("/events/finalization/preview?code=ABC%20123");
  expect(urls).toContain("/events/finalization?code=ABC%20123");
  expect(urls).toContain("/events/lifecycle?code=ABC%20123");
}
