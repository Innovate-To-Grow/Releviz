import { normalizeSlotGroups } from "@/lib/meetingWindows";
import { weeklyEvent } from "@/__tests__/lib/meeting-windows/fixtures/events";

export const weekly = normalizeSlotGroups(weeklyEvent);

export const now = Date.parse("2026-09-14T12:00:00Z");
