import { API_BASE, apiFetch, extractError } from "@/lib/api/config";
import { eventMutationError } from "@/lib/api/errors";

// Checks a proposed final meeting without saving it. The response also
// carries `recipientCount`, the confirmation `email` (see
// components/email/EmailPreview) and a `sample` recipient, with
// `email: null` when nobody would be emailed.
export async function previewFinalMeeting(code, payload, token) {
  const res = await apiFetch(
    `${API_BASE}/events/finalization/preview?code=${encodeURIComponent(code)}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    },
    token,
  );
  if (!res.ok) throw new Error(await extractError(res));
  return res.json();
}

export async function confirmFinalMeeting(code, payload, token) {
  const res = await apiFetch(
    `${API_BASE}/events/finalization?code=${encodeURIComponent(code)}`,
    {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    },
    token,
  );
  if (!res.ok) throw new Error(await extractError(res));
  return res.json();
}

export async function fetchFinalization(code, token) {
  const res = await apiFetch(
    `${API_BASE}/events/finalization?code=${encodeURIComponent(code)}`,
    {},
    token,
  );
  if (!res.ok) throw new Error(await extractError(res));
  return res.json();
}

export async function updateEventLifecycle(
  code,
  { status, expectedVersion, responseDeadline },
  token,
) {
  const res = await apiFetch(
    `${API_BASE}/events/lifecycle?code=${encodeURIComponent(code)}`,
    {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status, expectedVersion, responseDeadline }),
    },
    token,
  );
  if (!res.ok) throw new Error(await extractError(res));
  return res.json();
}

// What a lifecycle change would email, without changing anything: moving a
// finalized event back to `active` returns `{ cancellation: { recipientCount,
// email, sample } }` for the people told the meeting is canceled. A refused
// transition rejects with the server's wording and `status` 409.
// `responseDeadline` is the one the change itself would carry (null clears
// a deadline that has passed); left out, the event keeps its own.
export async function previewEventLifecycle(
  code,
  { status, responseDeadline },
  token,
) {
  const res = await apiFetch(
    `${API_BASE}/events/lifecycle/preview?code=${encodeURIComponent(code)}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status, responseDeadline }),
    },
    token,
  );
  if (!res.ok) throw await eventMutationError(res);
  return res.json();
}

export async function downloadFinalCalendar(code, token) {
  const res = await apiFetch(
    `${API_BASE}/events/finalization/calendar?code=${encodeURIComponent(code)}`,
    {},
    token,
  );
  if (!res.ok) throw new Error(await extractError(res));
  const disposition = res.headers?.get?.("content-disposition") || "";
  const filenameMatch = disposition.match(/filename="?([^";]+)"?/i);
  return {
    blob: await res.blob(),
    filename: filenameMatch?.[1] || `${code}.ics`,
  };
}
