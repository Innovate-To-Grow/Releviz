import { defaultView, normalizeSlotGroups } from "@/lib/meetingWindows";
import {
  weekly,
  now,
} from "@/__tests__/lib/meeting-windows/fixtures/default-view";
import { nineDateEvent } from "@/__tests__/lib/meeting-windows/fixtures/events";

describe("defaultView", () => {
  test("opens on the confirmed meeting when nothing is selected", () => {
    // A finalized weekly event opens on the week of its meeting even when
    // this week still has enabled days and a ranked window elsewhere.
    expect(
      defaultView({
        groups: weekly,
        finalMeeting: {
          startsAt: "2026-10-05T09:30:00Z",
          endsAt: "2026-10-05T10:30:00Z",
          channel: "inperson",
        },
        recommendations: [
          {
            channel: "inperson",
            suggestedStartsAt: "2026-09-23T09:00:00Z",
            slotIndices: [4, 5],
          },
        ],
        channel: "inperson",
        now,
        timeZone: "UTC",
      }),
    ).toEqual({ weekStart: "2026-10-04" });
    // A Saturday-overnight meeting starting after midnight stays in the week
    // of its Saturday column.
    expect(
      defaultView({
        groups: weekly,
        finalMeeting: {
          startsAt: "2026-10-04T00:00:00Z",
          endsAt: "2026-10-04T01:00:00Z",
        },
        now,
        timeZone: "UTC",
      }),
    ).toEqual({ weekStart: "2026-09-27" });
    // A selection still wins over the confirmed meeting.
    expect(
      defaultView({
        groups: weekly,
        selection: { startsAt: "2026-09-21T09:00:00Z", slotIndices: [0, 1] },
        finalMeeting: {
          startsAt: "2026-10-05T09:30:00Z",
          endsAt: "2026-10-05T10:30:00Z",
        },
        now,
        timeZone: "UTC",
      }),
    ).toEqual({ weekStart: "2026-09-20" });
    // Specific dates: the page holding the confirmed date.
    expect(
      defaultView({
        groups: normalizeSlotGroups(nineDateEvent),
        finalMeeting: {
          startsAt: "2026-08-28T09:00:00+00:00",
          endsAt: "2026-08-28T10:00:00+00:00",
        },
        now: Date.parse("2026-08-01T00:00:00Z"),
        timeZone: "UTC",
      }),
    ).toEqual({ page: 1 });
    // A meeting no slot matches falls back to its own date.
    expect(
      defaultView({
        groups: weekly,
        finalMeeting: {
          startsAt: "2026-10-06T15:00:00Z",
          endsAt: "2026-10-06T16:00:00Z",
        },
        now,
        timeZone: "UTC",
      }),
    ).toEqual({ weekStart: "2026-10-04" });
    expect(
      defaultView({
        groups: weekly,
        finalMeeting: { startsAt: "not a date", endsAt: "" },
        now,
        timeZone: "UTC",
      }),
    ).toEqual({ weekStart: "2026-09-13" });
  });
});
