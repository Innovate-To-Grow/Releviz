import { createLocalDateTimeResolver } from "@/lib/shared/time";
import { finiteOrNull } from "@/lib/calendar/windows";
import { localDateOf, addDays, weekdayOf } from "@/lib/calendar/dates";
import { resolveBoundary } from "@/lib/calendar/columns";

// --- selections -------------------------------------------------------------

export function recommendationMetrics(recommendation) {
  return {
    exact: true,
    weighted: finiteOrNull(
      recommendation.weightedAvailability ?? recommendation.weightedScore,
    ),
    unweighted: finiteOrNull(
      recommendation.unweightedAvailability ?? recommendation.unweightedScore,
    ),
    rank: recommendation.rank ?? null,
    fullyAvailableParticipantTotal:
      recommendation.fullyAvailableParticipantTotal ?? null,
    partiallyAvailableParticipantTotal:
      recommendation.partiallyAvailableParticipantTotal ?? null,
    unavailableParticipantTotal:
      recommendation.unavailableParticipantTotal ?? null,
  };
}

export function safeResolver(timeZone) {
  try {
    return createLocalDateTimeResolver(timeZone);
  } catch {
    return null;
  }
}

/**
 * The wall-clock boundaries of a recommended window in the order the API
 * validates them: the first slot's start, then every slot's end. The slots
 * come from the recommendation's own group and must agree with its start and
 * end (a snapshot can outlive an event edit that renumbered the slots);
 * otherwise only the recommendation's start and end are used.
 */
function windowBoundaries(recommendation, groups) {
  const startOffset = Number(recommendation.startDayOffset) || 0;
  const endOffset = Number(recommendation.endDayOffset) || 0;
  const group =
    groups.find((candidate) => candidate.key === recommendation.groupKey) ||
    groups.find(
      (candidate) =>
        candidate.kind === "weekday" &&
        candidate.weekday === Number(recommendation.weekday),
    );
  const slots = group
    ? recommendation.slotIndices.map((index) =>
        group.slots.find((slot) => slot.index === index),
      )
    : [];
  const first = slots[0];
  const last = slots[slots.length - 1];
  if (
    first &&
    slots.every(Boolean) &&
    first.localStart === recommendation.localStart &&
    first.startDayOffset === startOffset &&
    last.localEnd === recommendation.localEnd &&
    last.endDayOffset === endOffset
  ) {
    return [
      { dayOffset: first.startDayOffset, time: first.localStart },
      ...slots.map((slot) => ({
        dayOffset: slot.endDayOffset,
        time: slot.localEnd,
      })),
    ];
  }
  return [
    { dayOffset: startOffset, time: recommendation.localStart },
    { dayOffset: endOffset, time: recommendation.localEnd },
  ];
}

// Weekly suggestions are frozen when the snapshot is computed; move a stale
// one forward to the next occurrence of its weekday. Mirrors the API's
// `_weekly_suggestion`: a 15-day search from today in the event timezone in
// which every boundary of the window (not just its ends) must resolve to a
// single instant, so daylight-saving days are skipped exactly as the API does.
export function nextOccurrence(
  recommendation,
  groups,
  timeZone,
  now,
  resolver,
) {
  if (!resolver) return null;
  let today;
  try {
    today = localDateOf(new Date(now).toISOString(), timeZone);
  } catch {
    return null;
  }
  const boundaries = windowBoundaries(recommendation, groups);
  for (let offset = 0; offset < 15; offset += 1) {
    const base = addDays(today, offset);
    if (weekdayOf(base) !== Number(recommendation.weekday)) continue;
    const resolved = [];
    for (const boundary of boundaries) {
      const result = resolveBoundary(
        resolver,
        base,
        boundary.dayOffset,
        boundary.time,
      );
      if (result.error) break;
      resolved.push(result.value);
    }
    if (resolved.length !== boundaries.length) continue;
    const startsAt = resolved[0];
    const endsAt = resolved[resolved.length - 1];
    if (
      Date.parse(startsAt) >= now &&
      Date.parse(endsAt) > Date.parse(startsAt)
    )
      return { startsAt, endsAt };
  }
  return null;
}
