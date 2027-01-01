// Pure model for the organizer's meeting-time calendar: turns an event's slot
// groups into dated columns, resolves clicked cells into tz-aware windows the
// finalization API accepts, and maps recommendations/selections onto cells.
//
// Everything here is deterministic: `now` is always passed in, never read.

import { formatIsoForDateTimeLocal } from "@/lib/shared/time";
import { groupKind } from "@/lib/calendar/slots";
import { finalMeetingAnchor, anchorDate } from "@/lib/calendar/anchors";
import {
  dateFromMs,
  weekStartOf,
  addDays,
  COLUMNS_PER_PAGE,
} from "@/lib/calendar/dates";
import { pageCount } from "@/lib/calendar/columns";

export {
  COLUMNS_PER_PAGE,
  parseDate,
  dateFromMs,
  addDays,
  daysBetween,
  weekdayOf,
  weekStartOf,
  localDateOf,
  formatDate,
  formatWeekLabel,
} from "@/lib/calendar/dates";
export {
  normalizeSlotGroups,
  groupKind,
  windowSlotCount,
  slotByIndex,
} from "@/lib/calendar/slots";
export {
  buildColumns,
  upcomingColumns,
  startableRows,
  startableDays,
  pageCount,
  formatRangeLabel,
} from "@/lib/calendar/columns";
export {
  windowAt,
  cellState,
  cellMetrics,
  countsNobody,
  windowMetrics,
  formatWindowTimes,
  formatWindowLabel,
  formatDateLabel,
} from "@/lib/calendar/windows";
export { recommendationMetrics } from "@/lib/calendar/occurrences";
export {
  selectionFromRecommendation,
  recommendationForWindow,
  selectionFromWindow,
  selectionKey,
  selectionMatchesRecommendation,
} from "@/lib/calendar/selections";
export {
  rankedRecommendations,
  recommendationBlocks,
  selectionBlock,
  confirmedBlock,
} from "@/lib/calendar/overlays";

/**
 * Which week (weekly events) or page (specific dates) to show first: the
 * selection; else the confirmed meeting; else, for weekly events, the current
 * week while it still has an enabled day ahead; else the best recommendation;
 * else today.
 */
export function defaultView({
  groups,
  selection = null,
  finalMeeting = null,
  recommendations = [],
  channel = null,
  now,
  timeZone,
}) {
  const kind = groupKind(groups);
  const confirmed = finalMeetingAnchor(finalMeeting, groups, timeZone);
  const candidates = [
    selection,
    confirmed,
    ...(recommendations || []).filter(
      (candidate) => !channel || candidate.channel === channel,
    ),
  ].map((candidate) =>
    candidate
      ? {
          startsAt: candidate.suggestedStartsAt || candidate.startsAt,
          slotIndices: candidate.slotIndices,
          startDayOffset: candidate.startDayOffset,
          groupKey: candidate.groupKey,
        }
      : null,
  );
  const anchor = candidates.find(Boolean) || null;
  // Local wall clock of `now` in the event timezone ("YYYY-MM-DDTHH:MM").
  const localNow = (() => {
    try {
      return formatIsoForDateTimeLocal(
        new Date(now ?? 0).toISOString(),
        timeZone,
      );
    } catch {
      return `${dateFromMs(now ?? 0)}T00:00`;
    }
  })();
  const today = localNow.slice(0, 10);

  if (kind === "weekday") {
    if (selection || confirmed) {
      const date = anchorDate(anchor, groups, timeZone) || today;
      return { weekStart: weekStartOf(date) };
    }
    // Stay on the current week while it still has an enabled day ahead (today
    // counts until its window has ended); the ranked windows repeat weekly,
    // so the nearest week is the useful one.
    const thisWeek = weekStartOf(today);
    const upcomingThisWeek = groups.some((group) => {
      if (group.kind !== "weekday") return false;
      const date = addDays(thisWeek, group.weekday);
      if (date !== today) return date > today;
      const last = group.slots[group.slots.length - 1];
      return last.endDayOffset > 0 || last.localEnd > localNow.slice(11);
    });
    if (upcomingThisWeek) return { weekStart: thisWeek };
    const date = anchorDate(anchor, groups, timeZone) || today;
    return { weekStart: weekStartOf(date) };
  }

  const dateGroups = groups.filter((group) => group.kind === "date");
  if (anchor) {
    const groupIndex = dateGroups.findIndex((group) =>
      anchor.groupKey
        ? group.key === anchor.groupKey
        : group.slots.some((slot) => slot.index === anchor.slotIndices?.[0]),
    );
    if (groupIndex >= 0)
      return { page: Math.floor(groupIndex / COLUMNS_PER_PAGE) };
  }
  const upcoming = dateGroups.findIndex((group) => group.date >= today);
  if (upcoming >= 0) return { page: Math.floor(upcoming / COLUMNS_PER_PAGE) };
  return { page: Math.max(0, pageCount(groups) - 1) };
}
