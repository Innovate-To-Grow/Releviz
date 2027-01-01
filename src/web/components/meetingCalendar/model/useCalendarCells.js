import { useMemo } from "react";
import { availabilityKey } from "@/components/availability/Availability";
import {
  lerpColor,
  lerpVirtualColor,
} from "@/components/availability/ColorUtils";
import { formatTime } from "@/lib/shared/format";
import { cellMetrics, cellState, windowAt } from "@/lib/meetingWindows";
import {
  hasMixedOffsets,
  percent,
  stateSentence,
  slotTimeLabel,
} from "@/components/meetingCalendar/model/labels";

export function useCalendarCells({
  blocksView,
  range,
  results,
  channel,
  now,
  pickLock,
}) {
  const { blocks, confirmed } = blocksView;
  const {
    columns,
    metric,
    k,
    durationMinutes,
    neutral,
    hasSnapshot,
    nobodyCounted,
    counted,
    pickLocked,
    kind,
  } = range;

  // Per-cell view models, keyed by slot index. Recomputed only when the data
  // behind them changes; hover/focus never touch this map.
  const cellModels = useMemo(() => {
    const models = new Map();
    const blockRankByIndex = new Map();
    blocks.forEach((block) => {
      const column = columns[block.columnIndex];
      column.slots.slice(block.row, block.row + block.span).forEach((slot) => {
        if (!blockRankByIndex.has(slot.index) && block.rank != null)
          blockRankByIndex.set(slot.index, block.rank);
      });
    });
    // The confirmed overlay is aria-hidden, so its cells say so themselves.
    const confirmedIndices = new Set(
      confirmed
        ? columns[confirmed.columnIndex].slots
            .slice(confirmed.row, confirmed.row + confirmed.span)
            .map((slot) => slot.index)
        : [],
    );
    columns.forEach((column, columnIndex) => {
      const mixedOffsets = hasMixedOffsets(column);
      column.slots.forEach((slot, row) => {
        const metrics = cellMetrics(results, channel, slot.index);
        const value = metrics[metric];
        const shown = value === null ? 0 : value;
        const state = cellState({ column, row, k, now });
        // "blocked" is a window state: it also covers the k-1 open slots
        // before a block. Only a slot the organizer actually blocked hides
        // its share (stored as 0.0); an open slot whose window merely runs
        // into a block keeps its real share, like tail/past/dst cells do.
        const blockedSlot = Boolean(slot.blocked);
        // A window fails on whichever of its k boundaries cannot be resolved,
        // which is not necessarily the clicked cell's own boundary.
        const reason =
          state === "dst"
            ? windowAt(column, row, k).error
            : state === "blocked" && !blockedSlot
              ? `A ${durationMinutes}-minute meeting starting here would overlap a blocked time.`
              : undefined;
        const endSlot =
          column.slots[Math.min(column.slots.length - 1, row + k - 1)];
        const windowLabel =
          state === "startable"
            ? `${formatTime(slot.localStart)} – ${formatTime(endSlot.localEnd)}`
            : "";
        const weightedPercent = percent(metrics.weighted);
        const unweightedPercent = percent(metrics.unweighted);
        // A blocked slot is excluded from results (its share is stored as 0),
        // so it is described only by its state, never by a percentage.
        const cellNeutral = neutral || blockedSlot;
        const availabilityText = blockedSlot
          ? null
          : !hasSnapshot
            ? "No availability snapshot yet."
            : nobodyCounted
              ? "No responses counted yet."
              : `Free in this slot: weighted ${weightedPercent ?? 0}%, unweighted ${unweightedPercent ?? 0}%${
                  Number.isFinite(counted) ? ` of ${counted} responses` : ""
                }.`;
        const rank = blockRankByIndex.get(slot.index);
        const rankText = `${rank != null ? ` Inside recommended time #${rank}.` : ""}${
          confirmedIndices.has(slot.index)
            ? " Inside the confirmed meeting."
            : ""
        }`;
        // Locked, a time that could start a window says why it cannot.
        const pickable = state === "startable" && !pickLocked;
        const sentence =
          state === "startable" && pickLocked
            ? pickLock
            : stateSentence({
                state,
                reason,
                durationMinutes,
                windowLabel,
              });
        const when = `${column.headerLabel}, ${column.subLabel}, ${slotTimeLabel(slot, mixedOffsets)}`;
        const description = [availabilityText, sentence].filter(Boolean);
        models.set(slot.index, {
          index: slot.index,
          row,
          columnIndex,
          state,
          pickable,
          blockedSlot,
          level: availabilityKey(shown),
          neutral: cellNeutral,
          percentText:
            cellNeutral || value === null ? "" : `${percent(value)}%`,
          background: cellNeutral
            ? null
            : channel === "virtual"
              ? lerpVirtualColor(shown)
              : lerpColor(shown),
          ariaLabel: `${when}. ${description.join(" ")}${rankText}`,
          title: `${when}\n${description.join("\n")}${rankText ? `\n${rankText.trim()}` : ""}`,
          // While painting blocked times: a weekday mark applies to every
          // week, so the label names the weekday, not this week's date.
          editLabel:
            kind === "weekday"
              ? `${column.headerLabel} (every week), ${slotTimeLabel(slot, mixedOffsets)}`
              : `${when}`,
        });
      });
    });
    return models;
  }, [
    blocks,
    confirmed,
    columns,
    results,
    channel,
    metric,
    k,
    kind,
    now,
    neutral,
    hasSnapshot,
    nobodyCounted,
    counted,
    durationMinutes,
    pickLocked,
    pickLock,
  ]);

  return cellModels;
}
