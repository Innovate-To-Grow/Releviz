import { useEffect, useRef, useState } from "react";
import {
  selectionFromWindow,
  selectionKey,
  windowAt,
} from "@/lib/meetingWindows";
import { useDayOptions } from "@/components/results/otherTimes/useDayOptions";
import { useTimePreview } from "@/components/results/otherTimes/useTimePreview";
import {
  selectedDayAndRow,
  dayLabel,
} from "@/components/results/otherTimes/dayGroups";

export function useTimePicker({
  selection,
  event,
  pickable,
  channel,
  open,
  results,
  recommendations,
  onDayShown,
  onPreview,
  onBrowse,
  onToggle,
  onPick,
}) {
  const [dayKey, setDayKey] = useState(null);
  const [focusKey, setFocusKey] = useState(null);
  const [tabKey, setTabKey] = useState(null);
  // What the status line says, and how many times it has spoken: a repeat
  // of the same words must still change the text to be announced again.
  const [announcement, setAnnouncement] = useState({ text: "", count: 0 });
  const announce = (text) =>
    setAnnouncement((previous) => ({ text, count: previous.count + 1 }));
  const pickKey = selectionKey(selection);
  const [seenPick, setSeenPick] = useState(pickKey);
  if (pickKey !== seenPick) {
    setSeenPick(pickKey);
    // A pick made elsewhere (the calendar, Recommended times) brings the
    // list to its day; one made here leaves the list where it is.
    if (selection?.source !== "picker") setDayKey(null);
  }
  const listRef = useRef(null);
  const dayGroupRef = useRef(null);
  // The time chip with keyboard focus, so focus can move to its neighbour
  // when a clock tick or a refused pick removes it.
  const focusedTime = useRef(null);
  const timeZone = event.timezone || "UTC";
  const mixed = event.mode === "mixed";
  const {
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
  } = useDayOptions({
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
  });

  useEffect(() => {
    const focused = focusedTime.current;
    if (!focused) return;
    if (entryKeys.split("|").includes(focused.key)) return;
    focusedTime.current = null;
    const active = document.activeElement;
    if (active && active !== document.body) return;
    const chips = listRef.current?.querySelectorAll("button") || [];
    const target =
      chips[Math.min(focused.index, chips.length - 1)] ||
      dayGroupRef.current?.querySelector('[aria-pressed="true"]') ||
      document.querySelector("#organizer-other-times > summary");
    target?.focus();
  }, [entryKeys]);

  useTimePreview({ open, day, onDayShown, entries, focusKey, k, onPreview });

  // Takes the calendar to a day the organizer opens here, at `row` (else
  // its first open time); says whether the calendar's week or page moved.
  const browseTo = (target, row = target?.rows[0]) => {
    if (!target) return false;
    const window = windowAt(target.column, row, k);
    return Boolean(
      onBrowse?.({
        startsAt: window.startsAt,
        slotIndices: window.slotIndices,
        startDayOffset: target.column.slots[row].startDayOffset,
        groupKey: target.column.groupKey,
      }),
    );
  };

  // Where the list opens: at the pick (in this format), else the first day.
  const openingPlace = () => {
    if (selectedKey) {
      const place = selectedDayAndRow(days, selection, k);
      if (place) return place;
    }
    return { day: days[0], row: days[0]?.rows[0] };
  };

  const toggle = (next) => {
    onToggle(next);
    if (!next) return;
    // Reopening starts from the day of the pick again, and the calendar
    // goes there too.
    setDayKey(null);
    setFocusKey(null);
    const place = openingPlace();
    browseTo(place.day, place.row);
  };

  const choose = (entry) => {
    const picked = selectionFromWindow({
      column: day.column,
      row: entry.row,
      k,
      channel,
      results,
      event,
      recommendations,
    });
    // onPick refuses a start the clock has passed since the chips were built.
    const accepted = onPick(
      { ...picked, source: "picker" },
      {
        startsAt: picked.startsAt,
        slotIndices: picked.slotIndices,
        startDayOffset: day.column.slots[entry.row].startDayOffset,
        groupKey: day.column.groupKey,
      },
    );
    setTabKey(entry.key);
    announce(
      accepted
        ? `Selected ${dayLabel(day.column)}, ${entry.times}.`
        : "That time has just started. Pick another one.",
    );
  };

  const showDaysOf = (index) => {
    if (index < 0 || index >= groups.length) return;
    setDayKey(groups[index].days[0].column.key);
    // The calendar announces its own move; if it stayed put, say it here.
    if (!browseTo(groups[index].days[0]))
      announce(`Showing ${groups[index].label}.`);
  };

  return {
    setDayKey,
    setFocusKey,
    setTabKey,
    announcement,
    listRef,
    dayGroupRef,
    focusedTime,
    timeZone,
    mixed,
    k,
    weekly,
    total,
    groups,
    pickedDayKey,
    day,
    groupIndex,
    group,
    entries,
    tabStop,
    detailed,
    browseTo,
    toggle,
    choose,
    showDaysOf,
  };
}
