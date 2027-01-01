export const NO_GROUP = "No group";

export function keyOf(group) {
  return group.id ?? "ungrouped";
}

// `includedCount: null` means some but not all members count, without the
// listing saying how many.
export function countedText(group) {
  if (!group.count) return "—";
  if (group.includedCount === null) return "Some";
  if (group.includedCount === group.count) return "All";
  if (!group.includedCount) return "None";
  return `${group.includedCount} of ${group.count}`;
}
