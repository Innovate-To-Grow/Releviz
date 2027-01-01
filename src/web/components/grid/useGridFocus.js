import { useRef, useState } from "react";

export function useGridFocus({ cellPositions }) {
  const cellRefs = useRef(new Map());
  const [activeCellIndex, setActiveCellIndex] = useState(null);

  const positionByIndex = new Map(
    cellPositions.map((position) => [position.index, position]),
  );
  const rovingCellIndex = positionByIndex.has(activeCellIndex)
    ? activeCellIndex
    : cellPositions[0]?.index;

  const moveKeyboardFocus = (index, event) => {
    const current = positionByIndex.get(index);
    if (!current) return;

    let candidates = [];
    if (event.key === "ArrowRight") {
      candidates = cellPositions
        .filter(
          (cell) => cell.row === current.row && cell.column > current.column,
        )
        .sort((a, b) => a.column - b.column);
    } else if (event.key === "ArrowLeft") {
      candidates = cellPositions
        .filter(
          (cell) => cell.row === current.row && cell.column < current.column,
        )
        .sort((a, b) => b.column - a.column);
    } else if (event.key === "ArrowDown") {
      candidates = cellPositions
        .filter(
          (cell) => cell.column === current.column && cell.row > current.row,
        )
        .sort((a, b) => a.row - b.row);
    } else if (event.key === "ArrowUp") {
      candidates = cellPositions
        .filter(
          (cell) => cell.column === current.column && cell.row < current.row,
        )
        .sort((a, b) => b.row - a.row);
    } else if (event.key === "Home" && event.ctrlKey) {
      candidates = cellPositions;
    } else if (event.key === "End" && event.ctrlKey) {
      candidates = [...cellPositions].reverse();
    } else if (event.key === "Home") {
      candidates = cellPositions
        .filter((cell) => cell.row === current.row)
        .sort((a, b) => a.column - b.column);
    } else if (event.key === "End") {
      candidates = cellPositions
        .filter((cell) => cell.row === current.row)
        .sort((a, b) => b.column - a.column);
    } else {
      return;
    }

    const target = candidates[0];
    if (!target || target.index === index) return;
    event.preventDefault();
    setActiveCellIndex(target.index);
    cellRefs.current.get(target.index)?.focus();
  };

  return { cellRefs, rovingCellIndex, setActiveCellIndex, moveKeyboardFocus };
}
