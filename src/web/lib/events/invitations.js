import { API_BASE, apiFetch, extractError } from "@/lib/api/config";
import { rosterMutationError } from "@/lib/api/errors";

export async function fetchInvitations(code, token) {
  const res = await apiFetch(
    `${API_BASE}/events/invitations?code=${encodeURIComponent(code)}`,
    {},
    token,
  );
  if (!res.ok) throw new Error(await extractError(res));
  return res.json();
}

export async function markInvitationOpened(code, invitationToken) {
  const res = await apiFetch(`${API_BASE}/events/invitations/open`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ code, token: invitationToken }),
    // This endpoint is intentionally public. Avoid delaying it behind a
    // refresh request, and let the small telemetry write finish if the link
    // immediately redirects an unauthenticated visitor to sign in.
    skipAuthRefresh: true,
    keepalive: true,
  });
  if (!res.ok) throw new Error(await extractError(res));
  return true;
}

export async function sendInvitations(
  code,
  { emails, message = "", idempotencyKey },
  token,
) {
  const res = await apiFetch(
    `${API_BASE}/events/invitations?code=${encodeURIComponent(code)}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ emails, message, idempotencyKey }),
    },
    token,
  );
  if (!res.ok) throw await rosterMutationError(res);
  return res.json();
}

// `preview: true` only counts who would be reminded (and returns the reminder
// `email` and a `sample` recipient, or `email: null` when nobody is
// eligible); a real run carries its `idempotencyKey`. Only the keys given are
// sent.
export async function sendReminders(
  code,
  { idempotencyKey, preview } = {},
  token,
) {
  const body = {};
  if (idempotencyKey !== undefined) body.idempotencyKey = idempotencyKey;
  if (preview !== undefined) body.preview = preview;
  const res = await apiFetch(
    `${API_BASE}/events/reminders?code=${encodeURIComponent(code)}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    },
    token,
  );
  if (!res.ok) throw new Error(await extractError(res));
  return res.json();
}

export async function fetchDeliveryRequest(requestId, token) {
  const res = await apiFetch(
    `${API_BASE}/events/delivery-requests/${encodeURIComponent(requestId)}`,
    {},
    token,
  );
  if (!res.ok) throw new Error(await extractError(res));
  return res.json();
}

export async function retryDeliveryRequest(requestId, token) {
  const res = await apiFetch(
    `${API_BASE}/events/delivery-requests/${encodeURIComponent(requestId)}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: "{}",
    },
    token,
  );
  if (!res.ok) throw new Error(await extractError(res));
  return res.json();
}

// What "Retry failed recipients" would send, without sending it:
// `{ preview: true, retryable, obsolete, email }`, where `email` is the first
// failed email that would go out again (or null). A read of its own URL, not
// a flag on the retry: a server without the preview answers 404 here instead
// of sending the failed emails again.
export async function previewDeliveryRetry(requestId, token) {
  const res = await apiFetch(
    `${API_BASE}/events/delivery-requests/${encodeURIComponent(requestId)}/retry-preview`,
    {},
    token,
  );
  if (!res.ok) throw new Error(await extractError(res));
  return res.json();
}
