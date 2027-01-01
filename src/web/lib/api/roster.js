import { API_BASE, apiFetch } from "@/lib/api/config";
import { queryString, jsonOrError } from "@/lib/roster/requests";

export {
  createRosterImport,
  configureRosterImport,
  fetchRosterImportRows,
  commitRosterImport,
  cancelRosterImport,
} from "@/lib/rosterImport/requests";
export {
  fetchRosterGroups,
  createRosterGroup,
  renameRosterGroup,
  deleteRosterGroup,
  includeOnlyRosterGroup,
} from "@/lib/roster/groups";

export async function fetchRoster(
  code,
  {
    page = 1,
    pageSize = 50,
    search,
    group,
    submitted,
    invitationStatus,
    accountAccess,
    included,
  } = {},
  token,
) {
  const query = queryString({
    code,
    page,
    pageSize,
    search,
    group,
    submitted,
    invitationStatus,
    accountAccess,
    included,
  });
  const res = await apiFetch(`${API_BASE}/events/roster?${query}`, {}, token);
  return jsonOrError(res);
}

export async function fetchRosterSchedule(code, participantId, token) {
  const res = await apiFetch(
    `${API_BASE}/events/roster/${encodeURIComponent(participantId)}/schedule?code=${encodeURIComponent(code)}`,
    {},
    token,
  );
  return jsonOrError(res);
}

export async function patchRosterParticipant(
  code,
  participantId,
  payload,
  token,
) {
  const res = await apiFetch(
    `${API_BASE}/events/roster/${encodeURIComponent(participantId)}?code=${encodeURIComponent(code)}`,
    {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    },
    token,
  );
  return jsonOrError(res);
}

export async function patchRosterBulk(code, payload, token) {
  const res = await apiFetch(
    `${API_BASE}/events/roster/bulk?code=${encodeURIComponent(code)}`,
    {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    },
    token,
  );
  return jsonOrError(res);
}

const INVITATION_REQUEST_KEYS = [
  "participantIds",
  "filter",
  "resend",
  "idempotencyKey",
  "preview",
];

// Only the keys given are sent: a selection is `participantIds` or a
// `filter`, `preview: true` counts without sending (and returns the `email`
// the first recipient would get plus that `sample` recipient, or
// `email: null` when nobody would be sent one), and a real send carries its
// `idempotencyKey`.
export async function sendRosterInvitations(code, options = {}, token) {
  const body = {};
  INVITATION_REQUEST_KEYS.forEach((key) => {
    if (options[key] !== undefined) body[key] = options[key];
  });
  const res = await apiFetch(
    `${API_BASE}/events/roster/invitations?code=${encodeURIComponent(code)}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    },
    token,
  );
  return jsonOrError(res);
}

export async function deleteRosterParticipant(code, participantId, token) {
  const res = await apiFetch(
    `${API_BASE}/events/roster/${encodeURIComponent(participantId)}?code=${encodeURIComponent(code)}`,
    { method: "DELETE" },
    token,
  );
  return jsonOrError(res);
}
