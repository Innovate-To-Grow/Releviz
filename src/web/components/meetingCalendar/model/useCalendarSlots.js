import { useMemo } from "react";
import { createLocalDateTimeResolver } from "@/lib/shared/time";
import { normalizeSlotGroups, windowSlotCount } from "@/lib/meetingWindows";

export function useCalendarSlots(event) {
  const timeZone = event?.timezone || "UTC";
  // A bad zone should disable the affected windows without crashing either view.
  const resolver = useMemo(() => {
    try {
      return createLocalDateTimeResolver(timeZone);
    } catch (error) {
      return () => {
        throw error;
      };
    }
  }, [timeZone]);

  const groups = useMemo(() => normalizeSlotGroups(event), [event]);
  return { timeZone, groups, resolver, k: windowSlotCount(event) };
}
