import { API_BASE, extractError, writeAuthSession } from "@/lib/api/config";
import { normalizeAuthUser } from "@/lib/account/authUser";
import { securePasswordPayload } from "@/lib/account/passwordTransport";

export {
  requestPasswordResetCode,
  confirmPasswordReset,
  changePasswordApi,
  requestAccountDeletionCode,
  deleteAccountApi,
  logoutApi,
} from "@/lib/account/security";
export {
  fetchProfile,
  updateProfileApi,
  fetchAuthSession,
  fetchAuthSessions,
  revokeAuthSessions,
} from "@/lib/account/profile";

import { retryAfterSeconds } from "@/lib/api/errors";

async function codeRequestResponse(res) {
  let data;
  try {
    data = await res.json();
  } catch {
    const error = new Error(`HTTP ${res.status}`);
    error.status = res.status;
    error.retryAfterSeconds = retryAfterSeconds(res);
    throw error;
  }
  if (!res.ok) {
    const error = new Error(
      await extractError({ json: async () => data, status: res.status }),
    );
    error.status = res.status;
    error.retryAfterSeconds = retryAfterSeconds(res, data);
    throw error;
  }
  return data;
}

async function parseAuthResponse(res) {
  if (!res.ok) throw new Error(await extractError(res));
  const data = await res.json();
  if (data.access) {
    writeAuthSession({
      ...data,
      user: normalizeAuthUser(data.user),
    });
  }
  return data;
}

export async function loginWithPassword({ email, password }) {
  const payload = await securePasswordPayload({ email, password }, [
    "password",
  ]);
  const res = await fetch(`${API_BASE}/authn/login/`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
    credentials: "include",
  });
  return parseAuthResponse(res);
}

export async function impersonateLogin({ token }) {
  const res = await fetch(`${API_BASE}/authn/impersonate-login/`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ token }),
    credentials: "include",
  });
  return parseAuthResponse(res);
}

export async function requestLoginCode({ email }) {
  const res = await fetch(`${API_BASE}/authn/login/request-code/`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email }),
    credentials: "include",
  });
  return codeRequestResponse(res);
}

export async function verifyLoginCode({ email, code }) {
  const res = await fetch(`${API_BASE}/authn/login/verify-code/`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, code }),
    credentials: "include",
  });
  return parseAuthResponse(res);
}

export async function requestUnifiedEmailAuthCode({
  email,
  source,
  event,
  next,
}) {
  const res = await fetch(`${API_BASE}/authn/email-auth/request-code/`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      email,
      ...(source ? { source } : {}),
      ...(event ? { event } : {}),
      ...(next ? { next } : {}),
    }),
    credentials: "include",
  });
  return codeRequestResponse(res);
}

export async function verifyUnifiedEmailAuthCode({ email, code }) {
  const res = await fetch(`${API_BASE}/authn/email-auth/verify-code/`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, code }),
    credentials: "include",
  });
  return parseAuthResponse(res);
}

async function postRegistration(path, payload) {
  const securedPayload = await securePasswordPayload(payload, [
    "password",
    "password_confirm",
  ]);
  const res = await fetch(`${API_BASE}${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(securedPayload),
    credentials: "include",
  });
  if (!res.ok) throw new Error(await extractError(res));
  return res.json();
}

export function startRegistration(payload) {
  return postRegistration("/authn/register/", payload);
}

export function startTemporaryUpgradeRegistration(code, payload) {
  return postRegistration(
    `/events/temp-access/upgrade-registration?code=${encodeURIComponent(code)}`,
    payload,
  );
}

// A temporary member's upgrade sends its password and names here, together
// with the emailed code, so only the mailbox holder can choose them.
export async function verifyRegistration({ email, code, registration }) {
  const payload = registration
    ? await securePasswordPayload({ email, code, ...registration }, [
        "password",
        "password_confirm",
      ])
    : { email, code };
  const res = await fetch(`${API_BASE}/authn/register/verify-code/`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
    credentials: "include",
  });
  return parseAuthResponse(res);
}
