import { useMemo } from "react";
import { selectionBlock } from "@/lib/meetingWindows";

export function useWindowPreview({
  range,
  previewWindow,
  cellModels,
  blocksView,
  focusColumn,
  cells,
}) {
  const { painting, pickLocked, columns, hoverIndex, k } = range;
  const { selected } = blocksView;
  const { selectedIndices } = cells;

  // What the Other times picker is pointing at, and the day it lists.
  const candidateBlock = useMemo(() => {
    if (painting || pickLocked || !previewWindow) return null;
    const block = selectionBlock(previewWindow, columns);
    if (!block) return null;
    // Only a time that can still be picked, and not the pick itself (its
    // own block and label already show it).
    const index = columns[block.columnIndex].slots[block.row]?.index;
    if (cellModels.get(index)?.state !== "startable") return null;
    if (
      selected &&
      selected.columnIndex === block.columnIndex &&
      selected.row === block.row &&
      selected.span === block.span
    )
      return null;
    return block;
  }, [painting, pickLocked, previewWindow, columns, cellModels, selected]);
  const focusColumnIndex =
    painting || !focusColumn
      ? -1
      : columns.findIndex((column) => column.key === focusColumn);

  const previewBlock = useMemo(() => {
    if (painting || pickLocked) return null;
    const index = hoverIndex ?? null;
    if (index === null) return null;
    const model = cellModels.get(index);
    if (!model || model.state !== "startable") return null;
    if (selectedIndices.has(index) && selected && selected.row === model.row)
      return null;
    return { columnIndex: model.columnIndex, row: model.row, span: k };
  }, [
    painting,
    pickLocked,
    hoverIndex,
    cellModels,
    selectedIndices,
    selected,
    k,
  ]);

  return { candidateBlock, focusColumnIndex, previewBlock };
}
