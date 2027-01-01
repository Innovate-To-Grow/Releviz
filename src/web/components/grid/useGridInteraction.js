import { gridCells } from "@/components/grid/geometry";
import { usePaintStroke } from "@/components/grid/usePaintStroke";
import { useGridFocus } from "@/components/grid/useGridFocus";

export function useGridInteraction({ groups, readOnly, onCellPaint }) {
  const { cellPositions, blockedIndices } = gridCells(groups);

  const { startStroke, continueStroke, finishStroke, paintCell } =
    usePaintStroke({ readOnly, onCellPaint, blockedIndices });

  const { cellRefs, rovingCellIndex, setActiveCellIndex, moveKeyboardFocus } =
    useGridFocus({ cellPositions });

  function interactionFor(index) {
    // The roving tab stop, pointer strokes and keyboard
    // painting.
    return {
      ref: (node) => {
        if (node) cellRefs.current.set(index, node);
        else cellRefs.current.delete(index);
      },
      tabIndex: readOnly ? undefined : index === rovingCellIndex ? 0 : -1,
      onPointerDown: (event) => startStroke(index, event),
      onPointerMove: continueStroke,
      onPointerUp: finishStroke,
      onPointerCancel: finishStroke,
      onLostPointerCapture: finishStroke,
      onFocus: () => setActiveCellIndex(index),
      onKeyDown: (event) => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          paintCell(index, event, "keyboard");
          return;
        }
        moveKeyboardFocus(index, event);
      },
    };
  }

  return interactionFor;
}
