import {
  API_BASE,
  apiFetch,
  clearAuthSession,
  extractError,
} from "@/lib/api/config";
import { securePasswordPayload } from "@/lib/account/passwordTransport";

export async function requestPasswordResetCode({ email }) {
  const res = await fetch(`${API_BASE}/authn/password-reset/request-code/`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email }),
    credentials: "include",
  });
  if (!res.ok) throw new Error(await extractError(res));
  return res.json();
}

export async function confirmPasswordReset({
  email,
  code,
  password,
  passwordConfirm,
}) {
  // Resetting takes two calls: the code is exchanged for a short-lived
  // verification token, which then authorizes the new password.
  const verifyRes = await fetch(
    `${API_BASE}/authn/password-reset/verify-code/`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, code }),
      credentials: "include",
    },
  );
  if (!verifyRes.ok) throw new Error(await extractError(verifyRes));
  const { verification_token: verificationToken } = await verifyRes.json();

  const payload = await securePasswordPayload(
    {
      email,
      verification_token: verificationToken,
      new_password: password,
      new_password_confirm: passwordConfirm,
    },
    ["new_password", "new_password_confirm"],
  );
  const res = await fetch(`${API_BASE}/authn/password-reset/confirm/`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
    credentials: "include",
  });
  if (!res.ok) throw new Error(await extractError(res));
  const data = await res.json();
  clearAuthSession();
  return data;
}

export async function changePasswordApi({
  currentPassword,
  newPassword,
  newPasswordConfirm,
}) {
  const payload = await securePasswordPayload(
    {
      current_password: currentPassword,
      new_password: newPassword,
      new_password_confirm: newPasswordConfirm,
    },
    ["current_password", "new_password", "new_password_confirm"],
  );
  const res = await apiFetch(`${API_BASE}/authn/change-password/`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (!res.ok) throw new Error(await extractError(res));
  const data = await res.json();
  clearAuthSession();
  return data;
}

export async function requestAccountDeletionCode() {
  const res = await apiFetch(`${API_BASE}/authn/delete-account/request-code/`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: "{}",
  });
  if (!res.ok) throw new Error(await extractError(res));
  return res.json();
}

// Deleting is code-confirmed: the emailed code is exchanged for a short-lived
// verification token, which then authorizes the irreversible delete.
export async function deleteAccountApi({ code }) {
  const verifyRes = await apiFetch(
    `${API_BASE}/authn/delete-account/verify-code/`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ code }),
    },
  );
  if (!verifyRes.ok) throw new Error(await extractError(verifyRes));
  const { verification_token: verificationToken } = await verifyRes.json();

  const res = await apiFetch(`${API_BASE}/authn/delete-account/confirm/`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ verification_token: verificationToken }),
  });
  if (!res.ok) throw new Error(await extractError(res));
  const data = await res.json();
  clearAuthSession();
  return data;
}

export async function logoutApi() {
  const res = await fetch(`${API_BASE}/authn/logout/`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: "{}",
    credentials: "include",
  });
  if (!res.ok) throw new Error(await extractError(res));
  clearAuthSession();
}
