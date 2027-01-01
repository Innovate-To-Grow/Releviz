import { useCallback } from "react";
import { selectionFromWindow } from "@/lib/meetingWindows";

export const cellIndexFromEvent = (domEvent) => {
  const cell = domEvent.target?.closest?.("[data-cell-idx]");
  if (!cell) return null;
  const index = Number(cell.dataset.cellIdx);
  return Number.isInteger(index) ? index : null;
};

export function useCalendarInput({
  range,
  cells,
  cellModels,
  channel,
  results,
  event,
  onSelect,
  paint,
  scroll,
  moveFocus,
}) {
  const {
    pickLocked,
    columns,
    k,
    recommendations,
    painting,
    navigate,
    setActiveCellIndex,
    setHoverIndex,
  } = range;
  const { positionByIndex } = cells;
  const { paintIndex } = paint;
  const { refocusOnPageChange } = scroll;

  const selectCell = useCallback(
    (index) => {
      if (pickLocked) return;
      const position = positionByIndex.get(index);
      if (!position) return;
      const model = cellModels.get(index);
      if (!model || model.state !== "startable") return;
      const nextSelection = selectionFromWindow({
        column: columns[position.columnIndex],
        row: position.row,
        k,
        channel,
        results,
        event,
        recommendations,
      });
      if (nextSelection) onSelect?.(nextSelection);
    },
    [
      pickLocked,
      positionByIndex,
      cellModels,
      columns,
      k,
      channel,
      results,
      event,
      recommendations,
      onSelect,
    ],
  );

  const handleKeyDown = (domEvent) => {
    const index = cellIndexFromEvent(domEvent);
    if (index === null) return;
    if (domEvent.key === "Enter" || domEvent.key === " ") {
      domEvent.preventDefault();
      if (painting) paintIndex(index);
      else selectCell(index);
      return;
    }
    if (domEvent.key === "PageDown" || domEvent.key === "PageUp") {
      domEvent.preventDefault();
      refocusOnPageChange();
      navigate(domEvent.key === "PageDown" ? 1 : -1);
      return;
    }
    if (moveFocus(index, domEvent.key, domEvent.ctrlKey || domEvent.metaKey))
      domEvent.preventDefault();
  };

  const handleClick = (domEvent) => {
    // The stroke already painted on pointerdown; a click must never pick.
    if (painting) return;
    const index = cellIndexFromEvent(domEvent);
    if (index !== null) selectCell(index);
  };

  const handleFocus = (domEvent) => {
    const index = cellIndexFromEvent(domEvent);
    if (index === null) return;
    setActiveCellIndex(index);
    setHoverIndex(index);
  };

  const handlePointerOver = (domEvent) => {
    const index = cellIndexFromEvent(domEvent);
    if (index !== null) setHoverIndex(index);
  };

  const handlePointerLeave = () => setHoverIndex(null);

  return {
    handleKeyDown,
    handleClick,
    handleFocus,
    handlePointerOver,
    handlePointerLeave,
  };
}
