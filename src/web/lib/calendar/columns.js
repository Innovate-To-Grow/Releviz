import { DAY_LABELS } from "@/lib/shared/constants";
import {
  addDays,
  formatDate,
  COLUMNS_PER_PAGE,
  weekdayOf,
  weekStartOf,
  formatWeekLabel,
} from "@/lib/calendar/dates";
import { groupKind } from "@/lib/calendar/slots";
import { cellState } from "@/lib/calendar/windows";

// --- columns (one per visible day) ------------------------------------------

export function resolveBoundary(resolver, date, dayOffset, localTime) {
  try {
    return {
      value: resolver(`${addDays(date, dayOffset)}T${localTime}`),
      error: null,
    };
  } catch (error) {
    return { value: null, error: error.message };
  }
}

/**
 * Builds the visible columns.
 * - weekly groups + `view.weekStart`: one column per enabled weekday on that
 *   week, boundaries resolved through `resolver(localDateTime)`;
 * - date groups + `view.page`: up to seven configured dates, boundaries taken
 *   verbatim from the slots.
 * Each boundary is `{ startsAt, endsAt, error }`; errors are captured so a
 * daylight-saving gap only disables the affected cells.
 */
export function buildColumns({ groups, view, resolver }) {
  const kind = groupKind(groups);
  if (kind === "weekday") {
    const weekStart = view?.weekStart;
    if (!weekStart) return [];
    return groups
      .filter((group) => group.kind === "weekday")
      .map((group) => {
        const date = addDays(weekStart, group.weekday);
        const boundaries = group.slots.map((slot) => {
          const start = resolveBoundary(
            resolver,
            date,
            slot.startDayOffset,
            slot.localStart,
          );
          const end = resolveBoundary(
            resolver,
            date,
            slot.endDayOffset,
            slot.localEnd,
          );
          return {
            startsAt: start.value,
            endsAt: end.value,
            error: start.error || end.error,
          };
        });
        return {
          key: `${group.key}:${date}`,
          groupKey: group.key,
          groupLabel: group.label,
          kind,
          date,
          weekday: group.weekday,
          headerLabel: DAY_LABELS[group.weekday],
          subLabel: formatDate(date, { month: "short", day: "numeric" }),
          slots: group.slots,
          boundaries,
        };
      });
  }

  const page = Math.max(0, Number(view?.page) || 0);
  return groups
    .filter((group) => group.kind === "date")
    .slice(page * COLUMNS_PER_PAGE, (page + 1) * COLUMNS_PER_PAGE)
    .map((group) => ({
      key: group.key,
      groupKey: group.key,
      groupLabel: group.label,
      kind,
      date: group.date,
      weekday: weekdayOf(group.date),
      headerLabel: formatDate(group.date, { weekday: "short" }),
      subLabel: formatDate(group.date, { month: "short", day: "numeric" }),
      slots: group.slots,
      boundaries: group.slots.map((slot) => ({
        startsAt: slot.startsAt,
        endsAt: slot.endsAt,
        error:
          slot.startsAt && slot.endsAt
            ? null
            : "This slot has no resolved start or end time.",
      })),
    }));
}

/**
 * The calendar columns a time can still be picked from without the calendar:
 * each configured date, or each enabled weekday from yesterday (whose
 * after-midnight slots can still be ahead) until `weeks` weeks from `today`
 * (the event-local "YYYY-MM-DD"). Resolving boundaries is the costly part,
 * and it depends on the day only, not on the minute.
 */
export function upcomingColumns({ groups, resolver, today, weeks = 4 }) {
  if (groupKind(groups) !== "weekday") {
    const columns = [];
    for (let page = 0; page < pageCount(groups); page += 1) {
      columns.push(...buildColumns({ groups, view: { page }, resolver }));
    }
    return columns;
  }
  if (!today) return [];
  const from = addDays(today, -1);
  const end = addDays(today, weeks * 7);
  const columns = [];
  for (
    let weekStart = weekStartOf(from);
    weekStart < end;
    weekStart = addDays(weekStart, 7)
  ) {
    columns.push(
      ...buildColumns({ groups, view: { weekStart }, resolver }).filter(
        (column) => column.date >= from && column.date < end,
      ),
    );
  }
  return columns;
}

/** Of `columns`, the days with rows where a `k`-slot window can start. */
export function startableRows(columns, k, now) {
  return columns
    .map((column) => ({
      column,
      rows: column.slots
        .map((_slot, row) => row)
        .filter((row) => cellState({ column, row, k, now }) === "startable"),
    }))
    .filter((day) => day.rows.length > 0);
}

/** Every day on which a `k`-slot meeting can still start (see above). */
export function startableDays({ groups, k, now, resolver, today, weeks = 4 }) {
  return startableRows(
    upcomingColumns({ groups, resolver, today, weeks }),
    k,
    now,
  );
}

export function pageCount(groups) {
  const dates = groups.filter((group) => group.kind === "date").length;
  return Math.max(1, Math.ceil(dates / COLUMNS_PER_PAGE));
}

export function formatRangeLabel({ kind, view, groups, columns }) {
  if (kind === "weekday")
    return view?.weekStart ? formatWeekLabel(view.weekStart) : "";
  const total = groups.filter((group) => group.kind === "date").length;
  if (!total) return "";
  const page = Math.max(0, Number(view?.page) || 0);
  const first = page * COLUMNS_PER_PAGE + 1;
  const last = Math.min(total, (page + 1) * COLUMNS_PER_PAGE);
  const range =
    columns.length > 0
      ? ` · ${formatDate(columns[0].date, { month: "short", day: "numeric" })} – ${formatDate(
          columns[columns.length - 1].date,
          { month: "short", day: "numeric", year: "numeric" },
        )}`
      : "";
  return `Dates ${first}–${last} of ${total}${range}`;
}
