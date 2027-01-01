import { defaultView, normalizeSlotGroups } from "@/lib/meetingWindows";
import { nineDateEvent } from "@/__tests__/lib/meeting-windows/fixtures/events";
import { now } from "@/__tests__/lib/meeting-windows/fixtures/default-view";
import { LA } from "@/__tests__/lib/meeting-windows/fixtures/clock";

describe("defaultView", () => {
  test("picks the page holding the anchor, else the first upcoming date, else the last page", () => {
    const groups = normalizeSlotGroups(nineDateEvent);
    const onLastDate = {
      startsAt: "2026-08-28T09:00:00Z",
      slotIndices: [32, 33],
      groupKey: "date:2026-08-28",
    };
    expect(
      defaultView({ groups, selection: onLastDate, now, timeZone: "UTC" }),
    ).toEqual({ page: 1 });
    expect(
      defaultView({
        groups,
        selection: { ...onLastDate, groupKey: null },
        now,
        timeZone: "UTC",
      }),
    ).toEqual({ page: 1 });
    expect(
      defaultView({
        groups,
        recommendations: [
          {
            channel: "inperson",
            suggestedStartsAt: "2026-08-21T09:00:00Z",
            slotIndices: [4, 5],
            groupKey: "date:2026-08-21",
          },
        ],
        channel: "inperson",
        now,
        timeZone: "UTC",
      }),
    ).toEqual({ page: 0 });
    // An anchor that is not one of the configured dates falls back to today.
    expect(
      defaultView({
        groups,
        selection: {
          startsAt: "2026-08-28T09:00:00Z",
          slotIndices: [80],
          groupKey: "date:2026-09-01",
        },
        now: Date.parse("2026-08-27T12:00:00Z"),
        timeZone: "UTC",
      }),
    ).toEqual({ page: 1 });

    expect(
      defaultView({
        groups,
        now: Date.parse("2026-08-25T12:00:00Z"),
        timeZone: "UTC",
      }),
    ).toEqual({ page: 0 });
    expect(
      defaultView({
        groups,
        now: Date.parse("2026-08-27T00:00:00Z"),
        timeZone: "UTC",
      }),
    ).toEqual({ page: 1 });
    expect(
      defaultView({
        groups,
        now: Date.parse("2026-01-01T00:00:00Z"),
        timeZone: "UTC",
      }),
    ).toEqual({ page: 0 });
    expect(
      defaultView({
        groups,
        now: Date.parse("2026-09-01T00:00:00Z"),
        timeZone: "UTC",
      }),
    ).toEqual({ page: 1 });
    // Today in Los Angeles is still the 26th when it is 03:00Z on the 27th.
    expect(
      defaultView({
        groups,
        now: Date.parse("2026-08-27T03:00:00Z"),
        timeZone: LA,
      }),
    ).toEqual({ page: 0 });
  });
});
