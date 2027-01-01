function invitationStorageKey(code) {
  return `releviz.temp-access.invitation:${code}`;
}

export function readStoredInvitation(code) {
  try {
    return window.sessionStorage.getItem(invitationStorageKey(code)) || "";
  } catch {
    return "";
  }
}

export function storeInvitation(code, token) {
  try {
    window.sessionStorage.setItem(invitationStorageKey(code), token);
  } catch {
    // The token remains in component memory when session storage is unavailable.
  }
}

export function forgetInvitation(code) {
  try {
    window.sessionStorage.removeItem(invitationStorageKey(code));
  } catch {
    // Nothing else is persisted locally.
  }
}

export function makeUpgradeHref(eventCode) {
  const next = `/event?code=${encodeURIComponent(eventCode)}`;
  const params = new URLSearchParams({
    upgrade: "temporary",
    code: eventCode,
    next,
  });
  return `/signup?${params.toString()}`;
}
