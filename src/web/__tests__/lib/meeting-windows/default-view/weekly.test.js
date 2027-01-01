import { defaultView, normalizeSlotGroups } from "@/lib/meetingWindows";
import {
  weekly,
  now,
} from "@/__tests__/lib/meeting-windows/fixtures/default-view";
import { weeklyEvent } from "@/__tests__/lib/meeting-windows/fixtures/events";

// --- defaultView ------------------------------------------------------------

describe("defaultView", () => {
  test("uses the epoch week when neither a clock nor a ranked list is available", () => {
    expect(
      defaultView({
        groups: weekly,
        recommendations: null,
        timeZone: "UTC",
      }),
    ).toEqual({ weekStart: "1969-12-28" });
  });

  test("anchors weekly events on the selection, else the current week while a day remains, else the best recommendation, else today", () => {
    // A selection always wins, even when this week still has enabled days.
    expect(
      defaultView({
        groups: weekly,
        selection: {
          startsAt: "2026-09-21T09:00:00Z",
          slotIndices: [0, 1],
          groupKey: "weekday:1",
        },
        recommendations: [
          { channel: "inperson", suggestedStartsAt: "2026-10-05T09:00:00Z" },
        ],
        channel: "inperson",
        now,
        timeZone: "UTC",
      }),
    ).toEqual({ weekStart: "2026-09-20" });
    expect(
      defaultView({
        groups: weekly,
        selection: { startsAt: "2026-09-07T09:00:00Z", slotIndices: [0, 1] },
        now,
        timeZone: "UTC",
      }),
    ).toEqual({ weekStart: "2026-09-06" });

    const recommendations = [
      {
        rank: 1,
        channel: "inperson",
        suggestedStartsAt: "2026-09-23T09:00:00Z",
        slotIndices: [4, 5],
      },
      {
        rank: 2,
        channel: "virtual",
        suggestedStartsAt: "2026-09-30T09:00:00Z",
        slotIndices: [4, 5],
      },
    ];
    // Monday: Wednesday and Saturday are still ahead, so this week is shown
    // regardless of where the ranked windows were suggested.
    expect(
      defaultView({
        groups: weekly,
        recommendations,
        channel: "inperson",
        now,
        timeZone: "UTC",
      }),
    ).toEqual({ weekStart: "2026-09-13" });
    expect(defaultView({ groups: weekly, now, timeZone: "UTC" })).toEqual({
      weekStart: "2026-09-13",
    });

    // Thursday on a Mon/Wed-only event: nothing remains this week, so the
    // best recommendation of the channel decides, else today's week.
    const midweek = normalizeSlotGroups({
      ...weeklyEvent,
      slotGroups: weeklyEvent.slotGroups.slice(0, 2),
    });
    const thursday = Date.parse("2026-09-17T12:00:00Z");
    expect(
      defaultView({
        groups: midweek,
        recommendations,
        channel: "inperson",
        now: thursday,
        timeZone: "UTC",
      }),
    ).toEqual({ weekStart: "2026-09-20" });
    expect(
      defaultView({
        groups: midweek,
        recommendations,
        channel: "virtual",
        now: thursday,
        timeZone: "UTC",
      }),
    ).toEqual({ weekStart: "2026-09-27" });
    expect(
      defaultView({
        groups: midweek,
        recommendations,
        channel: null,
        now: thursday,
        timeZone: "UTC",
      }),
    ).toEqual({ weekStart: "2026-09-20" });
    expect(
      defaultView({
        groups: midweek,
        recommendations: [
          { channel: "virtual", startsAt: "2026-10-05T09:00:00Z" },
        ],
        channel: "inperson",
        now: thursday,
        timeZone: "UTC",
      }),
    ).toEqual({ weekStart: "2026-09-13" });
    expect(
      defaultView({ groups: midweek, now: thursday, timeZone: "UTC" }),
    ).toEqual({ weekStart: "2026-09-13" });

    // Today only counts while its window is still open: Wednesday 11:30 is
    // past the 11:00 end on a Mon/Wed event, so the best recommendation's
    // week is shown; at 10:59 this week still stands.
    expect(
      defaultView({
        groups: midweek,
        recommendations,
        channel: "inperson",
        now: Date.parse("2026-09-16T11:30:00Z"),
        timeZone: "UTC",
      }),
    ).toEqual({ weekStart: "2026-09-20" });
    expect(
      defaultView({
        groups: midweek,
        recommendations,
        channel: "inperson",
        now: Date.parse("2026-09-16T10:59:00Z"),
        timeZone: "UTC",
      }),
    ).toEqual({ weekStart: "2026-09-13" });
    // An overnight window that ends tomorrow is still open all day.
    expect(
      defaultView({
        groups: weekly,
        recommendations,
        channel: "inperson",
        now: Date.parse("2026-09-19T23:59:00Z"),
        timeZone: "UTC",
      }),
    ).toEqual({ weekStart: "2026-09-13" });

    // "Today" follows the event timezone: 13:00Z on Saturday is already
    // Sunday in Auckland, whose week still has every enabled day ahead.
    expect(
      defaultView({
        groups: weekly,
        now: Date.parse("2026-09-19T13:00:00Z"),
        timeZone: "Pacific/Auckland",
      }),
    ).toEqual({ weekStart: "2026-09-20" });
    expect(defaultView({ groups: weekly, now, timeZone: "Moon/Base" })).toEqual(
      { weekStart: "2026-09-13" },
    );
  });
});
