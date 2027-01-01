import { defaultView, normalizeSlotGroups } from "@/lib/meetingWindows";
import {
  weekly,
  now,
} from "@/__tests__/lib/meeting-windows/fixtures/default-view";
import { weeklyEvent } from "@/__tests__/lib/meeting-windows/fixtures/events";

describe("defaultView", () => {
  test("keeps Saturday-overnight windows in the week they start", () => {
    // 00:00Z Sunday is slot 10 of the Saturday column (startDayOffset 1).
    expect(
      defaultView({
        groups: weekly,
        selection: {
          startsAt: "2026-09-20T00:00:00Z",
          slotIndices: [10, 11],
          groupKey: "weekday:6",
        },
        now,
        timeZone: "UTC",
      }),
    ).toEqual({ weekStart: "2026-09-13" });
    // The recommendation's own offset is used when the slot is not in the
    // groups (Thursday the 24th on a Mon/Wed event: nothing remains this week).
    expect(
      defaultView({
        groups: normalizeSlotGroups({
          ...weeklyEvent,
          slotGroups: weeklyEvent.slotGroups.slice(0, 2),
        }),
        recommendations: [
          {
            channel: "inperson",
            suggestedStartsAt: "2026-09-27T00:00:00Z",
            slotIndices: [99],
            startDayOffset: 1,
          },
        ],
        now: Date.parse("2026-09-24T12:00:00Z"),
        timeZone: "UTC",
      }),
    ).toEqual({ weekStart: "2026-09-20" });
    // A window that starts on Saturday evening has no correction to make.
    expect(
      defaultView({
        groups: weekly,
        selection: {
          startsAt: "2026-09-19T23:30:00Z",
          slotIndices: [9, 10],
          groupKey: "weekday:6",
        },
        now,
        timeZone: "UTC",
      }),
    ).toEqual({ weekStart: "2026-09-13" });
  });
});
