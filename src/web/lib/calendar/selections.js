import { formatDateTimeInTimezone } from "@/lib/shared/format";
import {
  nextOccurrence,
  safeResolver,
  recommendationMetrics,
} from "@/lib/calendar/occurrences";
import { normalizeSlotGroups } from "@/lib/calendar/slots";
import {
  formatDateLabel,
  windowAt,
  formatWindowLabel,
  windowMetrics,
} from "@/lib/calendar/windows";

/**
 * Builds a selection from a ranked recommendation. Instants are kept verbatim
 * except for a stale weekly suggestion (`suggestedStartsAt` before `now`),
 * which moves to the next valid occurrence of its weekday; `resolver` may be
 * injected but is built from the event timezone when omitted.
 */
export function selectionFromRecommendation(
  recommendation,
  event,
  { now = null, resolver = null } = {},
) {
  if (!recommendation) return null;
  const timeZone = event?.timezone || "UTC";
  let startsAt = recommendation.suggestedStartsAt || recommendation.startsAt;
  let endsAt = recommendation.suggestedEndsAt || recommendation.endsAt;
  let rescheduled = false;
  if (
    recommendation.weekday != null &&
    Array.isArray(recommendation.slotIndices) &&
    recommendation.localStart &&
    recommendation.localEnd &&
    now != null &&
    Number.isFinite(Date.parse(startsAt)) &&
    Date.parse(startsAt) < now
  ) {
    const next = nextOccurrence(
      recommendation,
      normalizeSlotGroups(event),
      timeZone,
      now,
      resolver || safeResolver(timeZone),
    );
    if (next) {
      startsAt = next.startsAt;
      endsAt = next.endsAt;
      rescheduled = true;
    }
  }
  let dateLabel = "";
  try {
    dateLabel = formatDateLabel(startsAt, timeZone);
  } catch {
    dateLabel = "";
  }
  return {
    channel: recommendation.channel,
    startsAt,
    endsAt,
    slotIndices: Array.isArray(recommendation.slotIndices)
      ? [...recommendation.slotIndices]
      : null,
    groupKey: recommendation.groupKey || null,
    label:
      recommendation.label ||
      formatDateTimeInTimezone(startsAt, timeZone, {
        weekday: "short",
        hour: "numeric",
        minute: "2-digit",
      }),
    dateLabel,
    source: "recommendation",
    recommendation,
    rescheduled,
    metrics: recommendationMetrics(recommendation),
  };
}

function sameIndices(first, second) {
  return (
    Array.isArray(first) &&
    Array.isArray(second) &&
    first.length === second.length &&
    first.every((value, position) => value === second[position])
  );
}

/**
 * The listed recommendation that is exactly `window` (same channel, slots
 * and start instant), or null: a pick of that window is that recommendation.
 */
export function recommendationForWindow(recommendations, channel, window) {
  if (!window?.slotIndices) return null;
  return (
    (recommendations || []).find(
      (candidate) =>
        candidate.channel === channel &&
        sameIndices(candidate.slotIndices, window.slotIndices) &&
        Date.parse(candidate.suggestedStartsAt || candidate.startsAt) ===
          Date.parse(window.startsAt),
    ) || null
  );
}

export function selectionFromWindow({
  column,
  row,
  k,
  channel,
  results,
  event,
  recommendations = [],
}) {
  const window = windowAt(column, row, k);
  if (window.error) return null;
  const timeZone = event?.timezone || "UTC";
  const slots = column.slots.slice(row, row + k);
  const match = recommendationForWindow(recommendations, channel, window);
  if (match) {
    return {
      ...selectionFromRecommendation(match, event),
      startsAt: window.startsAt,
      endsAt: window.endsAt,
      source: "calendar",
    };
  }
  return {
    channel,
    startsAt: window.startsAt,
    endsAt: window.endsAt,
    slotIndices: window.slotIndices,
    groupKey: column.groupKey,
    label: formatWindowLabel(column, slots),
    dateLabel: formatDateLabel(window.startsAt, timeZone),
    source: "calendar",
    recommendation: null,
    rescheduled: false,
    metrics: {
      exact: false,
      ...windowMetrics(results, channel, window.slotIndices),
    },
  };
}

export function selectionKey(selection) {
  if (!selection?.startsAt) return null;
  return `${selection.channel}|${Date.parse(selection.startsAt)}|${Date.parse(
    selection.endsAt,
  )}`;
}

/**
 * Whether `selection` is the ranked window `recommendation`: same channel and
 * the same instants, or a stale weekly suggestion that was chosen from the
 * ranked list and moved to its next occurrence. A calendar pick of the same
 * weekday and time in another week is deliberately not a match (its instants
 * differ and only `selectionFromRecommendation` sets `rescheduled`).
 */
export function selectionMatchesRecommendation(selection, recommendation) {
  if (!selection || !recommendation) return false;
  if (selection.channel !== recommendation.channel) return false;
  if (
    Date.parse(selection.startsAt) ===
      Date.parse(recommendation.suggestedStartsAt || recommendation.startsAt) &&
    Date.parse(selection.endsAt) ===
      Date.parse(recommendation.suggestedEndsAt || recommendation.endsAt)
  )
    return true;
  return Boolean(
    selection.rescheduled &&
    recommendation.groupKey &&
    selection.groupKey === recommendation.groupKey &&
    sameIndices(selection.slotIndices, recommendation.slotIndices),
  );
}
