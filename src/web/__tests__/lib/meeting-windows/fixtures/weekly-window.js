import { windowSlotCount } from "@/lib/meetingWindows";
import { weeklyColumns } from "@/__tests__/lib/meeting-windows/fixtures/columns";
import { weeklyEvent } from "@/__tests__/lib/meeting-windows/fixtures/events";

export const [monday, , saturday] = weeklyColumns("2026-09-13");

export const k = windowSlotCount(weeklyEvent);

export const before = Date.parse("2026-09-14T08:59:59Z");
