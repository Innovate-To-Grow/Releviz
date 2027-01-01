import { useState } from "react";
import { logoutTempAccess } from "@/lib/api/tempAccess";
import { navigateTo } from "@/lib/shared/navigation";
import { makeUpgradeHref } from "@/components/temporaryAccess/session/invitation";

export function useExitSession({ eventCode, session, availability }) {
  const { access, clearSession } = session;
  const { flushPendingDraft, setSubmitError } = availability;
  const [logoutPending, setLogoutPending] = useState(false);
  const [upgradePending, setUpgradePending] = useState(false);
  const upgradeHref = access?.event?.code
    ? makeUpgradeHref(access.event.code)
    : "";
  const leavingPage = logoutPending || upgradePending;

  const upgradeToFullAccess = async (clickEvent) => {
    clickEvent.preventDefault();
    if (!upgradeHref || leavingPage) return;
    setUpgradePending(true);
    setSubmitError("");
    const saved = await flushPendingDraft();
    if (!saved) {
      setSubmitError(
        "Your latest changes could not be saved. Resolve the save error before upgrading.",
      );
      setUpgradePending(false);
      return;
    }
    navigateTo(upgradeHref);
  };
  const logout = async () => {
    if (logoutPending || upgradePending) return;
    setLogoutPending(true);
    setSubmitError("");
    const saved = await flushPendingDraft();
    if (!saved) {
      setSubmitError(
        "Your latest changes could not be saved. Resolve the save error before signing out.",
      );
      setLogoutPending(false);
      return;
    }
    try {
      await logoutTempAccess(eventCode);
    } catch {
      setSubmitError(
        "Sign out could not be confirmed. This temporary session may still be active; try again before leaving this device.",
      );
      setLogoutPending(false);
      return;
    }
    clearSession();
    setLogoutPending(false);
  };
  return {
    upgradeHref,
    leavingPage,
    upgradeToFullAccess,
    logout,
    logoutPending,
    upgradePending,
  };
}
