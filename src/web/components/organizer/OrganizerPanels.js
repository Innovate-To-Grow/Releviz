"use client";

import StatusBadge from "@/components/feedback/StatusBadge";

export { ManagedScheduleDrawer } from "@/components/organizer/ManagedScheduleDrawer";

function formatClockTime(value) {
  return new Date(value).toLocaleTimeString([], {
    hour: "numeric",
    minute: "2-digit",
  });
}

/**
 * The live-sync line under the event name: whether new responses are being
 * picked up on their own, and when the workspace last changed because of it.
 * There is no manual refresh; a failed pass is retried on its own. `live` is
 * null while the event is not active (the workspace still syncs then, at a
 * slower pace, but there are no responses to speak of).
 */
export function LiveSyncStatus({ live }) {
  if (!live) return null;
  const paused = Boolean(live.error);
  return (
    <p className="organizer-heading__live small mb-0">
      <StatusBadge
        status={paused ? "warning" : "success"}
        className="organizer-heading__live-badge me-2"
      >
        {paused ? "Live updates paused" : "Live"}
      </StatusBadge>
      {/* Only the state line is announced; the timestamp changes too often
          to be read out every time. */}
      <span role="status" className="text-secondary">
        {paused
          ? `${live.error} Retrying automatically.`
          : "New responses load automatically."}
      </span>
      {live.updatedAt ? (
        <>
          {" "}
          {/* The separator and the time wrap as one unit on narrow screens. */}
          <span className="organizer-heading__live-time text-secondary text-nowrap">
            <span aria-hidden="true">·</span>{" "}
            <time dateTime={new Date(live.updatedAt).toISOString()}>
              Updated {formatClockTime(live.updatedAt)}
            </time>
          </span>
        </>
      ) : null}
    </p>
  );
}

export function OrganizerHeader({ event, controls = null, live = null }) {
  return (
    <header className="organizer-heading page-header">
      <div className="page-header__copy organizer-heading__content">
        <span className="eyebrow organizer-eyebrow">Event workspace</span>
        <h2 className="organizer-title mb-1">
          {event?.name?.trim() || "Untitled event"}
        </h2>
        <LiveSyncStatus live={live} />
      </div>
      {/* The lifecycle badge lives in EventControls (passed as `controls`), so
          the header does not repeat it. `mw-100` lets the action row wrap
          inside narrow viewports instead of overflowing the page. */}
      <div
        className="page-header__actions organizer-heading__actions align-items-start mw-100"
        role="group"
        aria-label="Workspace actions"
      >
        {controls}
      </div>
    </header>
  );
}
