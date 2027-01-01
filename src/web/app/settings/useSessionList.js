import { useEffect, useState } from "react";
import { navigateTo } from "@/lib/shared/navigation";

export function useSessionList({
  completionResolved,
  completionActive,
  loading,
  user,
  listSessions,
  revokeSession,
  logoutAll,
}) {
  const [sessions, setSessions] = useState([]);
  const [sessionsLoading, setSessionsLoading] = useState(true);
  const [sessionError, setSessionError] = useState("");
  const [sessionAction, setSessionAction] = useState("");

  useEffect(() => {
    let cancelled = false;
    if (!completionResolved || completionActive || loading || !user) {
      return () => {};
    }
    listSessions()
      .then((items) => {
        if (!cancelled) setSessions(items);
      })
      .catch((err) => {
        if (!cancelled)
          setSessionError(err.message || "Unable to load active sessions.");
      })
      .finally(() => {
        if (!cancelled) setSessionsLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [completionActive, completionResolved, listSessions, loading, user]);

  const handleRevokeSession = async (session) => {
    setSessionError("");
    setSessionAction(session.id);
    try {
      const result = await revokeSession(session.id);
      if (result.currentRevoked) {
        navigateTo("/login?next=/settings");
        return;
      }
      setSessions((items) => items.filter((item) => item.id !== session.id));
    } catch (err) {
      setSessionError(err.message || "Unable to revoke this session.");
    } finally {
      setSessionAction("");
    }
  };

  const handleLogoutAll = async () => {
    setSessionError("");
    setSessionAction("all");
    try {
      await logoutAll();
    } catch (err) {
      setSessionError(err.message || "Unable to sign out all devices.");
      setSessionAction("");
    }
  };

  return {
    sessions,
    sessionsLoading,
    sessionError,
    sessionAction,
    handleRevokeSession,
    handleLogoutAll,
  };
}
