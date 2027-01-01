import { safeNextPath } from "@/lib/shared/navigation";

const AUTH_ENTRY_PATHS = new Set([
  "/email-auth-link",
  "/impersonate-login",
  "/login",
  "/recover",
  "/sign-in",
  "/sign-up",
  "/signup",
]);

export function destinationAfterAuthentication(next, data = {}) {
  const safeDestination = safeNextPath(next);
  const destinationUrl = new URL(safeDestination, "https://releviz.invalid");
  let destination = AUTH_ENTRY_PATHS.has(destinationUrl.pathname)
    ? "/dashboard"
    : safeDestination;
  const profileIncomplete =
    data?.requires_profile_completion || data?.next_step === "complete_profile";
  const completionUrl = new URL(destination, "https://releviz.invalid");

  if (
    completionUrl.pathname === "/settings" &&
    completionUrl.searchParams.get("complete_profile") === "1"
  ) {
    const nestedDestination = safeNextPath(
      completionUrl.searchParams.get("next"),
    );
    const nestedUrl = new URL(nestedDestination, "https://releviz.invalid");
    destination = AUTH_ENTRY_PATHS.has(nestedUrl.pathname)
      ? "/dashboard"
      : nestedDestination;
    if (profileIncomplete) {
      return `/settings?complete_profile=1&next=${encodeURIComponent(destination)}`;
    }
    return destination;
  }

  if (profileIncomplete) {
    return `/settings?complete_profile=1&next=${encodeURIComponent(destination)}`;
  }

  return destination;
}
