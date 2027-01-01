import { route } from "./session-mocks";
export function deferred() {
  const handle = {};
  handle.promise = new Promise((resolve, reject) => {
    handle.resolve = resolve;
    handle.reject = reject;
  });
  return handle;
}
export function failure(message, status) {
  return Object.assign(new Error(message), status ? { status } : {});
}
export const STORED_TOKEN_KEY = "releviz.temp-access.invitation:ABC123";
export const OPENING_TEXT = "Opening your invitation…";
export const INACTIVE_TITLE = "This invitation link isn't active";
export const INACTIVE_BODY =
  "It may have been replaced by a newer invitation, or the organizer changed the address it was sent to. Ask the organizer to send it again, or sign in if you have a Releviz account.";
export const THROTTLED_TEXT = "Too many attempts. Wait a moment and try again.";
export const OPEN_FAILED_TEXT =
  "We could not open your invitation. Check your connection and try again.";
export const SESSION_EXPIRED_TEXT =
  "This temporary session has expired. Open the link in your invitation email again to continue.";
export function useInvitationLink(token = "tok") {
  route.searchParams = new URLSearchParams(`code=ABC123&invitation=${token}`);
  window.history.replaceState(
    {},
    "",
    `/temp-access?code=ABC123&invitation=${token}`,
  );
}
