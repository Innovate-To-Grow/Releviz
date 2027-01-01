import { useCallback, useEffect, useRef } from "react";
import { cellIndexFromEvent } from "@/components/meetingCalendar/controls/useCalendarInput";

export function useCalendarPaint({ range, cells, blockedEditing, scroll }) {
  const { painting, paintReadOnly, setActiveCellIndex } = range;
  const { positionByIndex } = cells;
  const { scrollRef } = scroll;

  // The blocked-times stroke in progress (see the paint handlers below).
  const strokeRef = useRef({
    active: false,
    pointerId: null,
    visited: new Set(),
  });
  const finishStroke = useCallback(() => {
    strokeRef.current = { active: false, pointerId: null, visited: new Set() };
  }, []);

  // A stroke that leaves the grid still ends when the pointer is released
  // anywhere, or when the window loses focus mid-stroke. Keyed on the mode,
  // not on `blockedEditing` itself: every paint hands the calendar a new
  // marks array, and re-running this effect then would cut the stroke short
  // after its first cell.
  useEffect(() => {
    if (!painting) return undefined;
    window.addEventListener("pointerup", finishStroke);
    window.addEventListener("pointercancel", finishStroke);
    window.addEventListener("blur", finishStroke);
    return () => {
      finishStroke();
      window.removeEventListener("pointerup", finishStroke);
      window.removeEventListener("pointercancel", finishStroke);
      window.removeEventListener("blur", finishStroke);
    };
  }, [painting, finishStroke]);

  // Blocked-times painting. A stroke starts on pointerdown, paints each cell
  // it crosses once (pointer capture keeps the events coming while the
  // pointer leaves the grid, so the cell under it is hit-tested), and ends
  // on pointerup, cancel, lost capture, or the window losing focus. Enter
  // and Space paint the focused cell. Painting never picks a window.
  const paintIndex = (index) => {
    if (!painting || paintReadOnly || !positionByIndex.has(index)) return;
    blockedEditing.onPaint(index);
  };

  const handlePointerDown = (domEvent) => {
    if (paintReadOnly || domEvent.button > 0) return;
    const index = cellIndexFromEvent(domEvent);
    if (index === null) return;
    domEvent.preventDefault();
    strokeRef.current = {
      active: true,
      pointerId: domEvent.pointerId,
      visited: new Set([index]),
    };
    domEvent.currentTarget.setPointerCapture?.(domEvent.pointerId);
    // Tab returns to the last painted cell.
    setActiveCellIndex(index);
    paintIndex(index);
  };

  const handlePointerMove = (domEvent) => {
    const stroke = strokeRef.current;
    if (!stroke.active || stroke.pointerId !== domEvent.pointerId) return;
    domEvent.preventDefault();
    const hit = document
      .elementFromPoint?.(domEvent.clientX, domEvent.clientY)
      ?.closest?.("[data-cell-idx]");
    if (!hit || !scrollRef.current?.contains(hit)) return;
    const index = Number(hit.dataset.cellIdx);
    if (stroke.visited.has(index)) return;
    stroke.visited.add(index);
    paintIndex(index);
  };

  return { finishStroke, paintIndex, handlePointerDown, handlePointerMove };
}
