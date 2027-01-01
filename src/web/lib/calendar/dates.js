import { formatIsoForDateTimeLocal } from "@/lib/shared/time";

const DAY_MS = 86_400_000;

export const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;

export const COLUMNS_PER_PAGE = 7;

// --- calendar-date helpers ("YYYY-MM-DD" strings, UTC arithmetic) ----------

export function parseDate(date) {
  const [year, month, day] = String(date).split("-").map(Number);
  return Date.UTC(year, month - 1, day);
}

export function dateFromMs(ms) {
  return new Date(ms).toISOString().slice(0, 10);
}

export function addDays(date, days) {
  return dateFromMs(parseDate(date) + days * DAY_MS);
}

export function daysBetween(from, to) {
  return Math.round((parseDate(to) - parseDate(from)) / DAY_MS);
}

/** Sunday = 0 … Saturday = 6, matching the API and DAY_LABELS. */
export function weekdayOf(date) {
  return new Date(parseDate(date)).getUTCDay();
}

export function weekStartOf(date) {
  return addDays(date, -weekdayOf(date));
}

export function localDateOf(iso, timeZone) {
  return formatIsoForDateTimeLocal(iso, timeZone).slice(0, 10);
}

export function formatDate(date, options = {}) {
  return new Date(parseDate(date)).toLocaleDateString([], {
    timeZone: "UTC",
    ...options,
  });
}

/** "Sep 13 – 19, 2026", "Sep 28 – Oct 4, 2026", "Dec 28, 2026 – Jan 3, 2027". */
export function formatWeekLabel(weekStart) {
  const weekEnd = addDays(weekStart, 6);
  const start = new Date(parseDate(weekStart));
  const end = new Date(parseDate(weekEnd));
  const sameYear = start.getUTCFullYear() === end.getUTCFullYear();
  const sameMonth = sameYear && start.getUTCMonth() === end.getUTCMonth();
  if (sameMonth) {
    // Intl has no "day + year" pattern (modern ICU renders it as
    // "2026 (day: 19)"), so the trailing "19, 2026" is assembled by hand.
    return `${formatDate(weekStart, { month: "short", day: "numeric" })} – ${formatDate(
      weekEnd,
      { day: "numeric" },
    )}, ${end.getUTCFullYear()}`;
  }
  if (sameYear) {
    return `${formatDate(weekStart, { month: "short", day: "numeric" })} – ${formatDate(
      weekEnd,
      { month: "short", day: "numeric", year: "numeric" },
    )}`;
  }
  const full = { month: "short", day: "numeric", year: "numeric" };
  return `${formatDate(weekStart, full)} – ${formatDate(weekEnd, full)}`;
}
