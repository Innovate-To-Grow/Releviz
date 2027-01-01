export const isBlocked = (slot) => slot?.blocked === true;

export function gridCells(groups) {
  // Blocked cells are inert, so they take no part in the roving tab stop or
  // arrow-key movement and strokes never paint them.
  const cellPositions = groups.flatMap((group, column) =>
    (group?.slots || []).flatMap((slot, row) =>
      slot && !isBlocked(slot) ? [{ index: slot.index, row, column }] : [],
    ),
  );
  const blockedIndices = new Set(
    groups.flatMap((group) =>
      (group?.slots || []).flatMap((slot) =>
        isBlocked(slot) ? [slot.index] : [],
      ),
    ),
  );

  return { cellPositions, blockedIndices };
}
