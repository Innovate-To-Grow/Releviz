import {
  API_BASE,
  apiFetch,
  clearAuthSession,
  extractError,
  readAuthSession,
  writeAuthSession,
} from "@/lib/api/config";
import { normalizeAuthUser } from "@/lib/account/authUser";

function writeProfileSession(session, user) {
  if (!session) return;
  const profileComplete = Boolean(
    user?.firstName?.trim() && user?.lastName?.trim(),
  );
  writeAuthSession({
    ...session,
    user,
    next_step: profileComplete ? "account" : "complete_profile",
    requires_profile_completion: !profileComplete,
  });
}

export async function fetchProfile() {
  const res = await apiFetch(`${API_BASE}/authn/profile/`);
  if (!res.ok) throw new Error(await extractError(res));
  const data = await res.json();
  const user = normalizeAuthUser(data.user || data);
  const session = readAuthSession();
  writeProfileSession(session, user);
  return user;
}

export async function updateProfileApi(payload) {
  const res = await apiFetch(`${API_BASE}/authn/profile/`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (!res.ok) throw new Error(await extractError(res));
  const data = await res.json();
  const user = normalizeAuthUser(data.user || data);
  const session = readAuthSession();
  writeProfileSession(session, user);
  return user;
}

// Liveness check for the current session. It deliberately never writes the
// session store: writing would change the user object identity and re-run
// every effect keyed on `user` (for example the dashboard fetch).
export async function fetchAuthSession() {
  const res = await apiFetch(`${API_BASE}/authn/session/`);
  if (!res.ok) {
    const error = new Error(await extractError(res));
    error.status = res.status;
    throw error;
  }
  return res.json();
}

export async function fetchAuthSessions() {
  const res = await apiFetch(`${API_BASE}/authn/sessions/`);
  if (!res.ok) throw new Error(await extractError(res));
  const data = await res.json();
  return data.sessions || [];
}

export async function revokeAuthSessions({ sessionId = "", all = false }) {
  const res = await apiFetch(`${API_BASE}/authn/sessions/`, {
    method: "DELETE",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(all ? { all: true } : { sessionId }),
  });
  if (!res.ok) throw new Error(await extractError(res));
  const data = await res.json();
  if (data.currentRevoked) clearAuthSession();
  return data;
}
