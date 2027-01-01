import Alert from "@/components/feedback/Alert";
import AppButton from "@/components/ui/AppButton";
import EmptyState from "@/components/feedback/EmptyState";
import LoadingState from "@/components/feedback/LoadingState";
import Panel from "@/components/ui/Panel";
import StatusBadge from "@/components/feedback/StatusBadge";
import { SecurityIcon, SignOutIcon } from "@/components/ui/icons";
import { SectionIntro } from "@/components/settings/SectionIntro";

function describeSessionDevice(userAgent) {
  const value = (userAgent || "").trim();
  if (!value) return "Unknown browser";

  const browser = value.match(/Edg\//)
    ? "Edge"
    : value.match(/(?:Chrome|CriOS)\//)
      ? "Chrome"
      : value.match(/Firefox\//)
        ? "Firefox"
        : value.match(/Safari\//)
          ? "Safari"
          : "";
  const platform = value.match(/iPhone|iPad/)
    ? "iOS"
    : value.match(/Android/)
      ? "Android"
      : value.match(/Mac OS X/)
        ? "macOS"
        : value.match(/Windows/)
          ? "Windows"
          : value.match(/Linux/)
            ? "Linux"
            : "";

  if (browser && platform) return `${browser} on ${platform}`;
  return value.length > 80 ? "Browser session" : value;
}

export function SessionsPanel({
  sessionError,
  sessionsLoading,
  sessions,
  sessionAction,
  handleRevokeSession,
  handleLogoutAll,
}) {
  return (
    <Panel
      id="sessions"
      className="settings-section"
      aria-labelledby="active-sessions-heading"
    >
      <SectionIntro
        index="02"
        title="Active sessions"
        titleId="active-sessions-heading"
      >
        Revoke devices you no longer recognize. Access is invalidated
        immediately.
      </SectionIntro>
      <div className="d-flex flex-column gap-3">
        {sessionError && <Alert variant="danger">{sessionError}</Alert>}
        {sessionsLoading ? (
          <LoadingState label="Loading active sessions..." />
        ) : sessions.length ? (
          <ul className="list-group">
            {sessions.map((session) => (
              <li
                key={session.id}
                className="list-group-item d-flex flex-wrap align-items-center justify-content-between gap-3"
              >
                <div className="min-w-0">
                  <div className="d-flex flex-wrap align-items-center gap-2">
                    <strong>
                      {session.current ? "This device" : "Other device"}
                    </strong>
                    {session.current && (
                      <StatusBadge status="success">Current</StatusBadge>
                    )}
                  </div>
                  <div>{describeSessionDevice(session.userAgent)}</div>
                  <small className="text-secondary">
                    Last active {new Date(session.lastSeenAt).toLocaleString()}
                    {session.ipAddress ? ` · ${session.ipAddress}` : ""}
                  </small>
                </div>
                <AppButton
                  variant="outlined"
                  icon={<SignOutIcon />}
                  busy={sessionAction === session.id}
                  disabled={Boolean(sessionAction)}
                  onClick={() => handleRevokeSession(session)}
                >
                  {sessionAction === session.id
                    ? "Revoking..."
                    : session.current
                      ? "Sign out this device"
                      : "Revoke"}
                </AppButton>
              </li>
            ))}
          </ul>
        ) : (
          <EmptyState icon={<SecurityIcon />}>
            No active sessions were found.
          </EmptyState>
        )}
        <div className="d-flex flex-wrap gap-2">
          <AppButton
            variant="outlined"
            icon={<SignOutIcon />}
            busy={sessionAction === "all"}
            disabled={Boolean(sessionAction)}
            onClick={handleLogoutAll}
          >
            {sessionAction === "all"
              ? "Signing out..."
              : "Sign out all devices"}
          </AppButton>
        </div>
      </div>
    </Panel>
  );
}
