// Weekday + date + time without seconds, e.g. "Mon, Sep 14, 2026, 9:00 AM".
export function formatInTimezone(value, timezone) {
  const date = new Date(value);
  try {
    return date.toLocaleString([], {
      timeZone: timezone,
      weekday: "short",
      month: "short",
      day: "numeric",
      year: "numeric",
      hour: "numeric",
      minute: "2-digit",
    });
  } catch {
    // An unknown zone name: fall back to the browser's own zone.
    return date.toLocaleString();
  }
}

// Rows across every group of the stored `blockedSlots` map ({ key: [rows] }).
export function countBlockedSlots(blockedSlots) {
  if (!blockedSlots || typeof blockedSlots !== "object") return 0;
  return Object.values(blockedSlots).reduce(
    (total, rows) => total + (Array.isArray(rows) ? rows.length : 0),
    0,
  );
}

// "Edit event" and the Blocked times editor follow one rule: a finalized or
// archived event, or one with a confirmed meeting, is reactivated first.
export function editLockOf(event) {
  return {
    locked:
      ["finalized", "archived"].includes(event.status) ||
      Boolean(event.finalMeeting),
    reason: event.finalMeeting
      ? "Reactivate the event before editing a confirmed meeting."
      : `Reactivate this ${event.status} event before editing it.`,
  };
}

// A confirmed meeting that still stands (not cancelled by a reactivation).
export function isFinalized(event) {
  const meeting = event.finalMeeting;
  return (
    ["finalized", "archived"].includes(event.status) &&
    Boolean(meeting) &&
    meeting.active !== false
  );
}
