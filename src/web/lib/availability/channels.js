export function blockedSlotIndices(slotGroups) {
  const blocked = new Set();
  for (const group of Array.isArray(slotGroups) ? slotGroups : []) {
    for (const slot of group?.slots || []) {
      if (slot?.blocked) blocked.add(slot.index);
    }
  }
  return blocked;
}

// Organizer-blocked indices are hidden in the grid and ignored by results,
// so they never drive the copy button or the replace confirmation.
export function schedulesMatch(first = [], second = [], blocked = new Set()) {
  return (
    first.length === second.length &&
    first.every(
      (value, index) =>
        blocked.has(index) || Number(value) === Number(second[index]),
    )
  );
}

export function isPainted(schedule = [], startingValue, blocked = new Set()) {
  return schedule.some(
    (value, index) => !blocked.has(index) && Number(value) !== startingValue,
  );
}

export const BLOCKED_SLOTS_NOTE =
  "Grey striped times are blocked by the organizer and do not apply to this event.";
