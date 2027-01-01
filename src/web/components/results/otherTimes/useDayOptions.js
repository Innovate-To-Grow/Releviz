import { useMemo } from "react";
import { normalizeSlotGroups } from "@/lib/meetingWindows";
import {
  dayGroups,
  selectedDayAndRow,
  otherTimeEntries,
} from "@/components/results/otherTimes/dayGroups";

export function useDayOptions({
  pickable,
  event,
  selection,
  channel,
  pickKey,
  open,
  dayKey,
  results,
  recommendations,
  tabKey,
  focusKey,
}) {
  const { k, weekly, days, today } = pickable;
  const total = days.reduce((sum, day) => sum + day.rows.length, 0);
  const slotGroups = useMemo(() => normalizeSlotGroups(event), [event]);
  const datePositions = useMemo(
    () =>
      new Map(
        slotGroups
          .filter((group) => group.kind === "date")
          .map((group, position) => [group.key, position]),
      ),
    [slotGroups],
  );
  const groups = useMemo(
    () => dayGroups(days, { weekly, today, datePositions }),
    [days, weekly, today, datePositions],
  );
  // The pick counts here only in the format shown.
  const selectedKey =
    selection?.startsAt && selection.channel === channel ? pickKey : null;
  const pickedDayKey = useMemo(() => {
    if (!open || !selectedKey) return null;
    return selectedDayAndRow(days, selection, k)?.day.column.key ?? null;
  }, [open, selectedKey, selection, days, k]);
  const day =
    days.find((entry) => entry.column.key === dayKey) ||
    days.find((entry) => entry.column.key === pickedDayKey) ||
    days[0];
  const groupIndex = day
    ? groups.findIndex((group) => group.days.includes(day))
    : -1;
  const group = groups[groupIndex];
  const entries =
    open && day
      ? otherTimeEntries({
          day,
          k,
          channel,
          results,
          recommendations,
          selectedKey,
        })
      : [];
  const tabStop =
    entries.find((entry) => entry.key === tabKey) ||
    entries.find((entry) => entry.selected) ||
    entries[0];
  const detailed =
    entries.find((entry) => entry.key === focusKey) ||
    entries.find((entry) => entry.selected) ||
    entries[0];
  const entryKeys = entries.map((entry) => entry.key).join("|");

  return {
    k,
    weekly,
    days,
    total,
    groups,
    selectedKey,
    pickedDayKey,
    day,
    groupIndex,
    group,
    entries,
    tabStop,
    detailed,
    entryKeys,
  };
}
