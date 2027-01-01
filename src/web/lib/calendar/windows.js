import { formatDateTimeInTimezone } from "@/lib/shared/format";

// --- windows ----------------------------------------------------------------

/** Whether any slot of the `k`-slot window at `row` is blocked for the event. */
function windowBlocked(column, row, k) {
  return column.slots.slice(row, row + k).some((slot) => slot.blocked);
}

/**
 * The window of `k` slots starting at `row`, or an `error` when it cannot
 * start there: `invalid-duration`, then `blocked` (an organizer-blocked slot
 * among the window's rows, checked before the window is known to fit so it
 * also wins at the column's end), then `tail`, then the boundary's own
 * resolution message (a daylight-saving gap).
 */
export function windowAt(column, row, k) {
  if (!(k >= 1)) {
    return {
      slotIndices: null,
      startsAt: null,
      endsAt: null,
      error: "invalid-duration",
    };
  }
  if (windowBlocked(column, row, k)) {
    return {
      slotIndices: null,
      startsAt: null,
      endsAt: null,
      error: "blocked",
    };
  }
  if (row < 0 || row + k > column.slots.length) {
    return { slotIndices: null, startsAt: null, endsAt: null, error: "tail" };
  }
  for (let offset = 0; offset < k; offset += 1) {
    const boundary = column.boundaries[row + offset];
    if (!boundary || boundary.error) {
      return {
        slotIndices: null,
        startsAt: null,
        endsAt: null,
        error: boundary?.error || "This slot cannot be resolved.",
      };
    }
  }
  return {
    slotIndices: column.slots.slice(row, row + k).map((slot) => slot.index),
    startsAt: column.boundaries[row].startsAt,
    endsAt: column.boundaries[row + k - 1].endsAt,
    error: null,
  };
}

/**
 * Why the window starting at `row` cannot be picked, or `startable`. In
 * precedence order: `invalid-duration`, `blocked`, `tail`, `dst` (any
 * unresolvable boundary), `past`.
 */
export function cellState({ column, row, k, now }) {
  if (!(k >= 1)) return "invalid-duration";
  if (windowBlocked(column, row, k)) return "blocked";
  if (row + k > column.slots.length) return "tail";
  const window = windowAt(column, row, k);
  if (window.error) return "dst";
  if (now != null && Date.parse(window.startsAt) < now) return "past";
  return "startable";
}

export function finiteOrNull(value) {
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}

/**
 * A snapshot that counts nobody stores every share as 0, which would read as
 * "nobody is free" when it means "nobody has answered".
 */
export function countsNobody(results) {
  return (
    Number.isFinite(results?.countedResponseTotal) &&
    results.countedResponseTotal === 0
  );
}

export function cellMetrics(results, channel, index) {
  if (countsNobody(results)) return { weighted: null, unweighted: null };
  const channelResults = results?.channels?.[channel];
  return {
    weighted: finiteOrNull(channelResults?.weighted?.[index]),
    unweighted: finiteOrNull(channelResults?.unweighted?.[index]),
  };
}

/** Lowest per-slot share across the window (an upper bound on true attendance). */
export function windowMetrics(results, channel, slotIndices) {
  let weighted = null;
  let unweighted = null;
  (slotIndices || []).forEach((index) => {
    const metrics = cellMetrics(results, channel, index);
    if (metrics.weighted !== null)
      weighted =
        weighted === null
          ? metrics.weighted
          : Math.min(weighted, metrics.weighted);
    if (metrics.unweighted !== null)
      unweighted =
        unweighted === null
          ? metrics.unweighted
          : Math.min(unweighted, metrics.unweighted);
  });
  return { weighted, unweighted };
}

function dayOffsetSuffix(offset) {
  return offset ? ` +${offset}d` : "";
}

/** A window's local times: "09:00–10:00", "23:30–00:30 +1d". */
export function formatWindowTimes(slots) {
  if (!slots?.length) return "";
  const first = slots[0];
  const last = slots[slots.length - 1];
  return `${first.localStart}${dayOffsetSuffix(first.startDayOffset)}–${last.localEnd}${dayOffsetSuffix(last.endDayOffset)}`;
}

/** API-style label: "Mon 09:00–10:00", "Sat 23:30–00:30 +1d". */
export function formatWindowLabel(column, slots) {
  if (!slots?.length) return column.groupLabel;
  return `${column.groupLabel} ${formatWindowTimes(slots)}`;
}

export function formatDateLabel(iso, timeZone) {
  return formatDateTimeInTimezone(iso, timeZone, {
    weekday: "short",
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}
