import {
  COLUMNS_PER_PAGE,
  formatDate,
  formatWeekLabel,
  formatWindowTimes,
  recommendationForWindow,
  recommendationMetrics,
  selectionKey,
  weekStartOf,
  windowAt,
  windowMetrics,
} from "@/lib/meetingWindows";
import { shareOf } from "@/components/results/recommendations/scores";

// One open time as a chip: its start (the chip's visible name), its full
// local times, its weighted share, its rank when the same time is also
// recommended, and whether it is the current pick. A recommended time has
// its exact share, the one its chip in Recommended times prints; any other
// has its lowest slot's, an upper bound (as in Finalize).
export function otherTimeEntries({
  day,
  k,
  channel,
  results,
  recommendations,
  selectedKey,
}) {
  return day.rows.map((row, index) => {
    const window = windowAt(day.column, row, k);
    const recommendation = recommendationForWindow(
      recommendations,
      channel,
      window,
    );
    const { exact, weighted: share } = recommendation
      ? recommendationMetrics(recommendation)
      : {
          exact: false,
          ...windowMetrics(results, channel, window.slotIndices),
        };
    const times = formatWindowTimes(day.column.slots.slice(row, row + k));
    const [start, end] = times.split("–");
    return {
      row,
      index,
      key: `${day.column.key}:${row}`,
      startsAt: window.startsAt,
      times,
      start,
      end,
      share:
        share == null
          ? null
          : share > 0
            ? `${exact ? "" : "up to "}${shareOf(share)}%`
            : "0%",
      chipShare: share == null ? null : share > 0 ? shareOf(share) : "0",
      rank: recommendation?.rank ?? null,
      selected:
        selectedKey != null &&
        selectionKey({
          channel,
          startsAt: window.startsAt,
          endsAt: window.endsAt,
        }) === selectedKey,
    };
  });
}

export function dayLabel(column) {
  return formatDate(column.date, {
    weekday: "short",
    month: "short",
    day: "numeric",
  });
}

// The days shown together: a week of a weekly event (yesterday's
// after-midnight times join this week), or one of the calendar's pages of
// seven dates, so the groups match the calendar and stay put as dates pass.
export function dayGroups(days, { weekly, today, datePositions }) {
  const groups = [];
  days.forEach((day, index) => {
    const date = day.column.date;
    const key = weekly
      ? weekStartOf(today && date < today ? today : date)
      : Math.floor(
          (datePositions.get(day.column.key) ?? index) / COLUMNS_PER_PAGE,
        );
    const last = groups[groups.length - 1];
    if (last && last.key === key) last.days.push(day);
    else groups.push({ key, days: [day] });
  });
  return groups.map((group) => {
    const first = group.days[0].column.date;
    const final = group.days[group.days.length - 1].column.date;
    return {
      ...group,
      label: weekly
        ? formatWeekLabel(group.key)
        : first === final
          ? formatDate(first, {
              month: "short",
              day: "numeric",
              year: "numeric",
            })
          : `${formatDate(first, { month: "short", day: "numeric" })} – ${formatDate(final, { month: "short", day: "numeric", year: "numeric" })}`,
    };
  });
}

export function selectedDayAndRow(days, selection, k) {
  const start = Date.parse(selection.startsAt);
  for (const entry of days) {
    const row = entry.rows.find(
      (candidate) =>
        Date.parse(windowAt(entry.column, candidate, k).startsAt) === start,
    );
    if (row != null) return { day: entry, row };
  }
  return null;
}
