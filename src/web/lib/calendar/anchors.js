import { formatIsoForDateTimeLocal } from "@/lib/shared/time";
import { localDateOf, addDays, weekdayOf } from "@/lib/calendar/dates";
import { slotByIndex } from "@/lib/calendar/slots";

// --- default view -----------------------------------------------------------

export function anchorDate(anchor, groups, timeZone) {
  if (!anchor?.startsAt) return null;
  let localDate;
  try {
    localDate = localDateOf(anchor.startsAt, timeZone);
  } catch {
    return null;
  }
  // Overnight windows start on the previous calendar day's column.
  const first = Array.isArray(anchor.slotIndices)
    ? anchor.slotIndices[0]
    : null;
  const found = first != null ? slotByIndex(groups, first) : null;
  const offset =
    found?.slot.startDayOffset || Number(anchor.startDayOffset) || 0;
  return addDays(localDate, -offset);
}

// A confirmed meeting as a view anchor: its instant plus the slot it starts
// on, so an overnight meeting lands in the column (and week) it belongs to.
export function finalMeetingAnchor(finalMeeting, groups, timeZone) {
  if (!finalMeeting?.startsAt) return null;
  const startMs = Date.parse(finalMeeting.startsAt);
  if (!Number.isFinite(startMs)) return null;
  let localDate;
  let localTime;
  try {
    const local = formatIsoForDateTimeLocal(finalMeeting.startsAt, timeZone);
    localDate = local.slice(0, 10);
    localTime = local.slice(11);
  } catch {
    return null;
  }
  for (const group of groups) {
    for (const slot of group.slots) {
      const matches =
        group.kind === "date"
          ? slot.startsAt && Date.parse(slot.startsAt) === startMs
          : slot.localStart === localTime &&
            weekdayOf(addDays(localDate, -slot.startDayOffset)) ===
              group.weekday;
      if (matches) {
        return {
          startsAt: finalMeeting.startsAt,
          slotIndices: [slot.index],
          startDayOffset: slot.startDayOffset,
          groupKey: group.key,
        };
      }
    }
  }
  return { startsAt: finalMeeting.startsAt, slotIndices: null };
}
