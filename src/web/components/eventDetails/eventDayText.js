import { DAY_LABELS } from "@/lib/shared/constants";
import { formatDateList } from "@/lib/shared/format";

export function eventDayText(event) {
  if (
    event?.daySelectionType === "specific_dates" &&
    Array.isArray(event?.specificDates)
  ) {
    return formatDateList(event.specificDates);
  }
  return Array.isArray(event?.days)
    ? event.days
        .map((day) => DAY_LABELS[day])
        .filter(Boolean)
        .join(", ")
    : "";
}
