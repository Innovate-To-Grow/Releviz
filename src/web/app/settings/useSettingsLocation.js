import { useEffect, useSyncExternalStore } from "react";
import { navigateTo, safeNextPath } from "@/lib/shared/navigation";

function subscribeToLocation(callback) {
  window.addEventListener("popstate", callback);
  return () => window.removeEventListener("popstate", callback);
}

function locationSearch() {
  return window.location.search;
}

function serverLocationSearch() {
  return null;
}

// In-page sections listed in the sidebar navigation. The link whose target is
// the current URL fragment is highlighted (Profile by default), mirroring the
// previous `:target`-based CSS.
export const SETTINGS_SECTIONS = [
  { id: "profile", label: "Profile" },
  { id: "sessions", label: "Active sessions" },
  { id: "password", label: "Password" },
  { id: "danger-zone", label: "Danger zone" },
];

function subscribeToHash(callback) {
  window.addEventListener("hashchange", callback);
  return () => window.removeEventListener("hashchange", callback);
}

function locationHash() {
  return window.location.hash;
}

function serverLocationHash() {
  return "";
}

export function useSettingsLocation() {
  const search = useSyncExternalStore(
    subscribeToLocation,
    locationSearch,
    serverLocationSearch,
  );
  const hash = useSyncExternalStore(
    subscribeToHash,
    locationHash,
    serverLocationHash,
  );
  const completionResolved = search !== null;
  const completionQuery = new URLSearchParams(search || "");
  const completionActive = completionQuery.get("complete_profile") === "1";
  const completionNext = safeNextPath(completionQuery.get("next"));
  const activeSection = SETTINGS_SECTIONS.some(
    (section) => `#${section.id}` === hash,
  )
    ? hash.slice(1)
    : SETTINGS_SECTIONS[0].id;

  return {
    completionResolved,
    completionActive,
    completionNext,
    activeSection,
  };
}

export function useLoginRedirect({
  completionResolved,
  loading,
  user,
  securityActionInProgress,
  completionActive,
  completionNext,
}) {
  useEffect(() => {
    if (completionResolved && !loading && !user && !securityActionInProgress) {
      const settingsDestination = completionActive
        ? `/settings?complete_profile=1&next=${encodeURIComponent(completionNext)}`
        : "/settings";
      navigateTo(
        completionActive
          ? `/login?next=${encodeURIComponent(settingsDestination)}`
          : "/login?next=/settings",
      );
    }
  }, [
    completionActive,
    completionNext,
    completionResolved,
    loading,
    securityActionInProgress,
    user,
  ]);
}
