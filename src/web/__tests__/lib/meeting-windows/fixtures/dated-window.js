import { windowSlotCount } from "@/lib/meetingWindows";
import { dateColumns } from "@/__tests__/lib/meeting-windows/fixtures/columns";
import { dateEvent } from "@/__tests__/lib/meeting-windows/fixtures/events";

export const [thursday] = dateColumns(dateEvent);

export const durationSlots = windowSlotCount(dateEvent);
