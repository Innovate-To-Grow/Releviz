import { API_BASE, apiFetch, extractError } from "@/lib/api/config";
import { eventMutationError } from "@/lib/api/errors";

export {
  previewFinalMeeting,
  confirmFinalMeeting,
  fetchFinalization,
  updateEventLifecycle,
  previewEventLifecycle,
  downloadFinalCalendar,
} from "@/lib/events/finalization";
export {
  fetchInvitations,
  markInvitationOpened,
  sendInvitations,
  sendReminders,
  fetchDeliveryRequest,
  retryDeliveryRequest,
  previewDeliveryRetry,
} from "@/lib/events/invitations";

export async function createEvent(
  {
    name,
    startTime,
    endTime,
    slotMinutes,
    days,
    mode,
    location,
    participantViewPermission,
    daySelectionType,
    specificDates,
    responseDeadline,
    timezone,
    remindersEnabled,
    reminderHoursBefore,
    accessMode = "invite_only",
    startingAvailability = "available",
    meetingDurationMinutes = 30,
    status = "active",
  },
  token,
) {
  const res = await apiFetch(
    `${API_BASE}/events`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name,
        startTime,
        endTime,
        slotMinutes,
        days,
        mode,
        location,
        participantViewPermission,
        daySelectionType,
        specificDates,
        responseDeadline,
        timezone,
        remindersEnabled,
        reminderHoursBefore,
        accessMode,
        startingAvailability,
        meetingDurationMinutes,
        status,
      }),
    },
    token,
  );
  if (!res.ok) throw new Error(await extractError(res));
  return res.json();
}

export async function fetchEvent(code, token) {
  const res = await apiFetch(
    `${API_BASE}/events?code=${encodeURIComponent(code)}`,
    {},
    token,
  );
  if (!res.ok) throw new Error(await extractError(res));
  return res.json();
}

export async function updateEvent(code, payload, token) {
  const res = await apiFetch(
    `${API_BASE}/events?code=${encodeURIComponent(code)}`,
    {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    },
    token,
  );
  if (!res.ok) throw await eventMutationError(res);
  return res.json();
}

export async function duplicateEvent(code, payload, token) {
  const res = await apiFetch(
    `${API_BASE}/events/duplicate?code=${encodeURIComponent(code)}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    },
    token,
  );
  if (!res.ok) throw await eventMutationError(res);
  return res.json();
}

export async function deleteEvent(code, payload, token) {
  const res = await apiFetch(
    `${API_BASE}/events?code=${encodeURIComponent(code)}`,
    {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    },
    token,
  );
  if (!res.ok) throw await eventMutationError(res);
  return res.json();
}

export async function fetchEventResults(code, token) {
  const res = await apiFetch(
    `${API_BASE}/events/results?code=${encodeURIComponent(code)}`,
    {},
    token,
  );
  if (!res.ok) throw new Error(await extractError(res));
  return res.json();
}

// The small change digest the organizer workspace polls: event version and
// status, result-snapshot freshness, and roster head counts with the time of
// the latest roster write.
export async function fetchEventActivity(code, token) {
  const res = await apiFetch(
    `${API_BASE}/events/activity?code=${encodeURIComponent(code)}`,
    {},
    token,
  );
  if (!res.ok) throw new Error(await extractError(res));
  return res.json();
}

// The organizer workspace's change stream (Server-Sent Events, see
// lib/liveStream.js). The stream is read incrementally, so the response is
// handed back unread: the caller checks the status and reads the body.
// `apiFetch` still adds the bearer token and refreshes it once after a 401,
// which is how a stream reopened after a `reconnect` frame gets a fresh one.
export function openEventStream(code, { signal } = {}) {
  return apiFetch(
    `${API_BASE}/events/stream?code=${encodeURIComponent(code)}`,
    { signal, headers: { Accept: "text/event-stream" } },
  );
}
