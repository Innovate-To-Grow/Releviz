import { useMemo } from "react";

export function useCalendarPositions({ blocksView, range, cellModels }) {
  const { selected, blocks, confirmed } = blocksView;
  const { columns, activeCellIndex, painting } = range;

  const selectedIndices = useMemo(() => {
    if (!selected) return new Set();
    const column = columns[selected.columnIndex];
    return new Set(
      column.slots
        .slice(selected.row, selected.row + selected.span)
        .map((slot) => slot.index),
    );
  }, [selected, columns]);

  const positions = useMemo(
    () =>
      columns.flatMap((column, columnIndex) =>
        column.slots.map((slot, row) => ({
          index: slot.index,
          row,
          columnIndex,
        })),
      ),
    [columns],
  );
  const positionByIndex = useMemo(
    () => new Map(positions.map((position) => [position.index, position])),
    [positions],
  );

  const firstStartable = positions.find(
    (position) => cellModels.get(position.index)?.state === "startable",
  );
  const bestBlock = blocks.find((block) => block.best) || null;
  // One tab stop: the focused cell, else the selected window, else the
  // confirmed meeting, else the best ranked window, else the first startable
  // cell. While painting every cell is a target, so the focused cell or the
  // first one.
  let rovingIndex = positions[0]?.index;
  if (positionByIndex.has(activeCellIndex)) rovingIndex = activeCellIndex;
  else if (painting) rovingIndex = positions[0]?.index;
  else if (selected)
    rovingIndex = columns[selected.columnIndex].slots[selected.row]?.index;
  else if (confirmed)
    rovingIndex = columns[confirmed.columnIndex].slots[confirmed.row]?.index;
  else if (bestBlock)
    rovingIndex = columns[bestBlock.columnIndex].slots[bestBlock.row]?.index;
  else if (firstStartable) rovingIndex = firstStartable.index;

  return {
    selectedIndices,
    positions,
    positionByIndex,
    firstStartable,
    rovingIndex,
  };
}
