export function useCalendarFocus({ range, scroll, cells }) {
  const { setActiveCellIndex, setHoverIndex } = range;
  const { scrollRef } = scroll;
  const { positionByIndex, positions } = cells;

  const focusCell = (index) => {
    setActiveCellIndex(index);
    setHoverIndex(index);
    scrollRef.current?.querySelector(`[data-cell-idx="${index}"]`)?.focus();
  };

  const moveFocus = (index, key, ctrl) => {
    const current = positionByIndex.get(index);
    if (!current) return false;
    let candidates = [];
    if (key === "ArrowRight") {
      candidates = positions
        .filter(
          (p) => p.row === current.row && p.columnIndex > current.columnIndex,
        )
        .sort((a, b) => a.columnIndex - b.columnIndex);
    } else if (key === "ArrowLeft") {
      candidates = positions
        .filter(
          (p) => p.row === current.row && p.columnIndex < current.columnIndex,
        )
        .sort((a, b) => b.columnIndex - a.columnIndex);
    } else if (key === "ArrowDown") {
      candidates = positions
        .filter(
          (p) => p.columnIndex === current.columnIndex && p.row > current.row,
        )
        .sort((a, b) => a.row - b.row);
    } else if (key === "ArrowUp") {
      candidates = positions
        .filter(
          (p) => p.columnIndex === current.columnIndex && p.row < current.row,
        )
        .sort((a, b) => b.row - a.row);
    } else if (key === "Home" && ctrl) {
      candidates = positions;
    } else if (key === "End" && ctrl) {
      candidates = [...positions].reverse();
    } else if (key === "Home") {
      candidates = positions
        .filter((p) => p.row === current.row)
        .sort((a, b) => a.columnIndex - b.columnIndex);
    } else if (key === "End") {
      candidates = positions
        .filter((p) => p.row === current.row)
        .sort((a, b) => b.columnIndex - a.columnIndex);
    } else {
      return false;
    }
    const target = candidates[0];
    if (target && target.index !== index) focusCell(target.index);
    return true;
  };

  return moveFocus;
}
