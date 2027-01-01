import { formatTime } from "@/lib/shared/format";

export function percent(value) {
  return value === null || value === undefined
    ? null
    : Math.max(0, Math.min(100, Math.round(value * 100)));
}

// "1:00 AM – 1:30 AM"; with `withOffset`, "1:00 AM – 1:30 AM (UTC-07:00)" so
// the two 1:00 AM slots of a fall-back date can be told apart.
export function slotTimeLabel(slot, withOffset = false) {
  const start = `${formatTime(slot.localStart)}${slot.startDayOffset ? ` +${slot.startDayOffset}d` : ""}`;
  const end = `${formatTime(slot.localEnd)}${slot.endDayOffset ? ` +${slot.endDayOffset}d` : ""}`;
  const offset =
    withOffset && slot.startOffset ? ` (UTC${slot.startOffset})` : "";
  return `${start} – ${end}${offset}`;
}

// A specific date whose slots do not all share one UTC offset crosses a
// daylight-saving change; its wall-clock times alone no longer identify a slot.
export function hasMixedOffsets(column) {
  const offsets = new Set();
  column.slots.forEach((slot) => {
    if (slot.startOffset) offsets.add(slot.startOffset);
  });
  return offsets.size > 1;
}

// One sentence per `cellState`: startable, blocked, tail, past, dst; the
// default covers `invalid-duration`. `reason` overrides the generic sentence
// for `dst` (the boundary that failed) and for a `blocked` window whose own
// slot is open (it would merely run into a block).
export function stateSentence({ state, reason, durationMinutes, windowLabel }) {
  switch (state) {
    case "startable":
      return `Starts a ${durationMinutes}-minute window ${windowLabel}.`;
    case "blocked":
      return reason || "This time is blocked for the event.";
    case "tail":
      return `Not enough time remains for a ${durationMinutes}-minute meeting.`;
    case "past":
      return "This time has passed.";
    case "dst":
      return reason || "This time cannot be scheduled.";
    default:
      return "No meeting window can start here.";
  }
}
