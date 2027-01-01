import { useEffect } from "react";
import { windowAt } from "@/lib/meetingWindows";

export function useTimePreview({
  open,
  day,
  onDayShown,
  entries,
  focusKey,
  k,
  onPreview,
}) {
  // The calendar highlights the day listed (a passive mark, no navigation).
  const shownDay = open && day ? day.column.key : null;
  useEffect(() => {
    onDayShown?.(shownDay);
  }, [shownDay, onDayShown]);

  // The time under the pointer or focus, drawn on the calendar. Worked out
  // from the current chips, so it follows a new share and goes away with a
  // chip a clock tick removes; only plain values reach the effect.
  const previewEntry = entries.find((entry) => entry.key === focusKey);
  const previewStartsAt = previewEntry?.startsAt ?? null;
  const previewSlots = previewEntry
    ? windowAt(day.column, previewEntry.row, k).slotIndices.join(",")
    : "";
  const previewGroup = previewEntry ? day.column.groupKey : null;
  const previewLabel = previewEntry
    ? `${previewEntry.start}${previewEntry.chipShare != null ? ` · ${previewEntry.chipShare}%` : ""}`
    : "";
  useEffect(() => {
    onPreview?.(
      previewStartsAt
        ? {
            startsAt: previewStartsAt,
            slotIndices: previewSlots.split(",").map(Number),
            groupKey: previewGroup,
            label: previewLabel,
          }
        : null,
    );
  }, [previewStartsAt, previewSlots, previewGroup, previewLabel, onPreview]);
}
