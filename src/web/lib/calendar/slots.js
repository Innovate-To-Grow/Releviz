import { DAY_LABELS } from "@/lib/shared/constants";
import { formatIsoForDateTimeLocal } from "@/lib/shared/time";
import { DATE_ONLY, daysBetween } from "@/lib/calendar/dates";

// --- slot groups -------------------------------------------------------------

/**
 * Normalizes `event.slotGroups` into `{ key, kind, label, weekday, date, slots }`.
 * Accepts the API shape (weekday:N / date:YYYY-MM-DD groups) and older
 * fixtures whose slots only carry `startsAt`/`endsAt` and whose key is a bare
 * date; groups without usable slots are dropped. Every slot carries
 * `blocked` (organizer-blocked for this event; false when the API or an
 * older fixture omits it).
 */
export function normalizeSlotGroups(event) {
  const timeZone = event?.timezone || "UTC";
  const groups = Array.isArray(event?.slotGroups) ? event.slotGroups : [];
  const normalized = [];
  groups.forEach((group) => {
    if (!group || typeof group !== "object") return;
    const key = String(group.key ?? "");
    let kind = "date";
    let weekday = null;
    let date = null;
    if (group.weekday != null || key.startsWith("weekday:")) {
      kind = "weekday";
      weekday = Number(group.weekday ?? key.slice("weekday:".length));
      if (!Number.isInteger(weekday) || weekday < 0 || weekday > 6) return;
    } else if (typeof group.date === "string" && DATE_ONLY.test(group.date)) {
      date = group.date;
    } else if (key.startsWith("date:") && DATE_ONLY.test(key.slice(5))) {
      date = key.slice(5);
    } else if (DATE_ONLY.test(key)) {
      date = key;
    }

    const slots = [];
    (Array.isArray(group.slots) ? group.slots : []).forEach((slot) => {
      if (!slot || !Number.isInteger(slot.index)) return;
      let { localStart, localEnd } = slot;
      let startDayOffset = Number(slot.startDayOffset) || 0;
      let endDayOffset = Number(slot.endDayOffset) || 0;
      if ((!localStart || !localEnd) && slot.startsAt && slot.endsAt) {
        try {
          const start = formatIsoForDateTimeLocal(slot.startsAt, timeZone);
          const end = formatIsoForDateTimeLocal(slot.endsAt, timeZone);
          if (kind === "date" && !date) date = start.slice(0, 10);
          localStart = localStart || start.slice(11);
          localEnd = localEnd || end.slice(11);
          if (kind === "date") {
            startDayOffset = daysBetween(date, start.slice(0, 10));
            endDayOffset = daysBetween(date, end.slice(0, 10));
          }
        } catch {
          return;
        }
      }
      if (!localStart || !localEnd) return;
      slots.push({
        index: slot.index,
        localStart,
        localEnd,
        startDayOffset,
        endDayOffset,
        startsAt: slot.startsAt ?? null,
        endsAt: slot.endsAt ?? null,
        startOffset: slot.startOffset ?? null,
        endOffset: slot.endOffset ?? null,
        blocked: Boolean(slot.blocked),
      });
    });
    if (!slots.length) return;
    if (kind === "date" && !date) return;
    normalized.push({
      key,
      kind,
      label:
        group.label || (kind === "weekday" ? DAY_LABELS[weekday] : date) || key,
      weekday,
      date,
      slots,
    });
  });
  return normalized;
}

export function groupKind(groups) {
  return groups[0]?.kind === "weekday" ? "weekday" : "date";
}

/** Slots per meeting window, or 0 when the duration does not divide evenly. */
export function windowSlotCount(event) {
  const duration = Number(event?.meetingDurationMinutes);
  const slotMinutes = Number(event?.slotMinutes);
  if (!(duration > 0) || !(slotMinutes > 0) || duration % slotMinutes !== 0)
    return 0;
  return duration / slotMinutes;
}

export function slotByIndex(groups, index) {
  for (const group of groups) {
    const slot = group.slots.find((candidate) => candidate.index === index);
    if (slot) return { group, slot };
  }
  return null;
}
