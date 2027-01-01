export function groupsOf(event) {
  return Array.isArray(event?.slotGroups) ? event.slotGroups : [];
}

/**
 * What the marks are hydrated from: the event's stored blocks (one mark per
 * slot index) and a key naming the index space they live in (the code, the
 * groups in order with their slot counts, and the blocks themselves). Rows
 * keep their meaning while the key is unchanged (the server keeps stored
 * blocks on the same terms), so unsaved marks can carry over.
 */
export function hydrationOf(event) {
  const savedMarks = marksFromEvent(event);
  const geometry = groupsOf(event)
    .map((group) => `${group?.key}:${(group?.slots || []).length}`)
    .join(",");
  return {
    savedMarks,
    key: `${event?.code}|${geometry}|${savedMarks.join("")}`,
  };
}

/**
 * One mark per slot index: 1 where the event currently blocks the slot. The
 * length follows `slotCount`, or the highest slot index when a payload
 * omits it, so the array lines up with participant availability arrays.
 */
function marksFromEvent(event) {
  const slots = groupsOf(event).flatMap((group) => group?.slots || []);
  const blocked = new Set(
    slots.filter((slot) => slot?.blocked === true).map((slot) => slot.index),
  );
  const length =
    Number(event?.slotCount) ||
    slots.reduce((largest, slot) => Math.max(largest, slot.index + 1), 0);
  return Array.from({ length }, (_, index) => (blocked.has(index) ? 1 : 0));
}

// Wire shape: the marked rows of each group (positions within `group.slots`,
// which survive non-geometry edits); groups without marks are dropped.
export function serializeMarks(marks, groups) {
  return groups.reduce((blockedSlots, group) => {
    const rows = (group?.slots || []).flatMap((slot, row) =>
      Number(marks[slot.index]) > 0 ? [row] : [],
    );
    if (rows.length > 0) blockedSlots[group.key] = rows;
    return blockedSlots;
  }, {});
}

export function marksMatch(first, second) {
  return (
    first.length === second.length &&
    first.every((value, index) => value === second[index])
  );
}
