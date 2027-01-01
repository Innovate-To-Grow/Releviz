import { useCallback, useEffect, useImperativeHandle, useRef } from "react";
import { defaultView } from "@/lib/meetingWindows";
import { scrollContainerToCell } from "@/components/meetingCalendar/controls/scroll";

export function useCalendarScroll({
  highlightRank,
  blocksView,
  preview,
  range,
  ref,
  now,
}) {
  const { blocks } = blocksView;
  const { candidateBlock } = preview;
  const {
    columns,
    effectiveView,
    groups,
    timeZone,
    setView,
    setActiveCellIndex,
  } = range;

  const scrollRef = useRef(null);
  // Set by keyboard paging so focus follows the grid into the new range
  // instead of dropping to the document when the old cells unmount.
  const refocusAfterViewChange = useRef(false);

  function refocusOnPageChange() {
    refocusAfterViewChange.current = true;
  }

  const scrollCellIntoView = useCallback((index) => {
    if (typeof window === "undefined") return;
    window.setTimeout(() => {
      const container = scrollRef.current;
      const cell = container?.querySelector(`[data-cell-idx="${index}"]`);
      if (container && cell) scrollContainerToCell(container, cell);
    }, 0);
  }, []);

  // What a picker points at (an Other time, or a recommended chip's
  // outline): the grid scrolls, inside itself, to show it.
  const highlightedBlock =
    highlightRank == null
      ? null
      : blocks.find((block) => block.rank === highlightRank) || null;
  const emphasis = candidateBlock || highlightedBlock;
  const emphasisIndex = emphasis
    ? (columns[emphasis.columnIndex].slots[emphasis.row]?.index ?? null)
    : null;
  useEffect(() => {
    if (emphasisIndex != null) scrollCellIntoView(emphasisIndex);
  }, [emphasisIndex, scrollCellIntoView]);

  // After PageUp/PageDown the focused cell may have unmounted (specific-date
  // pages render different slots); put focus back on the grid's tab stop.
  useEffect(() => {
    if (!refocusAfterViewChange.current) return;
    refocusAfterViewChange.current = false;
    const active = scrollRef.current?.querySelector(
      '[role="gridcell"][tabindex="0"]',
    );
    if (active && active !== document.activeElement) active.focus();
  }, [effectiveView]);

  useImperativeHandle(
    ref,
    () => ({
      reveal(target) {
        if (!target) return;
        const next = defaultView({
          groups,
          selection: target,
          recommendations: [],
          now,
          timeZone,
        });
        setView(next);
        const first = Array.isArray(target.slotIndices)
          ? target.slotIndices[0]
          : null;
        if (first != null) {
          setActiveCellIndex(first);
          scrollCellIntoView(first);
        }
      },
      // Moves the calendar to show `target` (its week or page, and the grid
      // scrolled to it) without moving the grid's tab stop: for a picker
      // browsing days, not for a pick. Returns whether the week or page
      // changed (its range label then announces the move).
      showWindow(target) {
        if (!target) return false;
        const next = defaultView({
          groups,
          selection: target,
          recommendations: [],
          now,
          timeZone,
        });
        setView(next);
        const first = Array.isArray(target.slotIndices)
          ? target.slotIndices[0]
          : null;
        if (first != null) scrollCellIntoView(first);
        return (
          next.weekStart !== effectiveView.weekStart ||
          (next.page ?? 0) !== (effectiveView.page ?? 0)
        );
      },
    }),
    [
      groups,
      now,
      timeZone,
      scrollCellIntoView,
      effectiveView,
      setView,
      setActiveCellIndex,
    ],
  );

  return { scrollRef, refocusOnPageChange };
}
