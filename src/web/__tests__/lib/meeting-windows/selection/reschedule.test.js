import { selectionFromRecommendation } from "@/lib/meetingWindows";
import {
  staleWeeklyRecommendation,
  apiDateRecommendation,
} from "@/__tests__/lib/meeting-windows/fixtures/recommendations";
import {
  weeklyEvent,
  dateEvent,
} from "@/__tests__/lib/meeting-windows/fixtures/events";
import {
  utcResolver,
  localeDateTime,
  DATE_LABEL_OPTIONS,
  LA,
  laResolver,
} from "@/__tests__/lib/meeting-windows/fixtures/clock";

describe("selectionFromRecommendation", () => {
  test("re-anchors a stale weekly suggestion to the next occurrence when a resolver is given", () => {
    const now = Date.parse("2026-09-14T12:00:00Z"); // Monday, after 09:00
    const selection = selectionFromRecommendation(
      staleWeeklyRecommendation,
      weeklyEvent,
      { now, resolver: utcResolver },
    );

    expect(selection).toMatchObject({
      channel: "inperson",
      startsAt: "2026-09-21T09:00:00.000Z",
      endsAt: "2026-09-21T10:00:00.000Z",
      slotIndices: [0, 1],
      groupKey: "weekday:1",
      label: "Mon 09:00–10:00",
      dateLabel: localeDateTime(
        "2026-09-21T09:00:00Z",
        "UTC",
        DATE_LABEL_OPTIONS,
      ),
      rescheduled: true,
      recommendation: staleWeeklyRecommendation,
      metrics: { exact: true, weighted: 0.75, unweighted: 0.7, rank: 2 },
    });
    expect(staleWeeklyRecommendation.suggestedStartsAt).toBe(
      "2026-09-07T09:00:00Z",
    );

    // Earlier the same day the occurrence is today.
    expect(
      selectionFromRecommendation(staleWeeklyRecommendation, weeklyEvent, {
        now: Date.parse("2026-09-14T08:00:00Z"),
        resolver: utcResolver,
      }),
    ).toMatchObject({
      startsAt: "2026-09-14T09:00:00.000Z",
      rescheduled: true,
    });

    // A suggestion still in the future is left alone.
    expect(
      selectionFromRecommendation(staleWeeklyRecommendation, weeklyEvent, {
        now: Date.parse("2026-09-01T00:00:00Z"),
        resolver: utcResolver,
      }),
    ).toMatchObject({ startsAt: "2026-09-07T09:00:00Z", rescheduled: false });

    // Date recommendations never move, even when they are in the past.
    expect(
      selectionFromRecommendation(apiDateRecommendation, dateEvent, {
        now,
        resolver: utcResolver,
      }),
    ).toMatchObject({ startsAt: "2026-08-20T09:00:00Z", rescheduled: false });
  });

  test("skips daylight-saving days while re-anchoring, with or without an injected resolver", () => {
    const recommendation = {
      ...staleWeeklyRecommendation,
      groupKey: "weekday:0",
      weekday: 0,
      localStart: "02:30",
      localEnd: "03:30",
      suggestedStartsAt: "2026-03-01T10:30:00Z",
      suggestedEndsAt: "2026-03-01T11:30:00Z",
    };
    const laEvent = { ...weeklyEvent, timezone: LA };
    const now = Date.parse("2026-03-02T00:00:00Z");
    const expected = {
      startsAt: "2026-03-15T09:30:00.000Z",
      endsAt: "2026-03-15T10:30:00.000Z",
      rescheduled: true,
    };

    // 2026-03-08 02:30 does not exist in Los Angeles, so the next Sunday wins.
    expect(
      selectionFromRecommendation(recommendation, laEvent, {
        now,
        resolver: laResolver,
      }),
    ).toMatchObject(expected);
    // The resolver is built from the event timezone when a caller omits it:
    // a stale suggestion must never reach the API verbatim.
    expect(
      selectionFromRecommendation(recommendation, laEvent, { now }),
    ).toMatchObject(expected);
    expect(
      selectionFromRecommendation(staleWeeklyRecommendation, weeklyEvent, {
        now: Date.parse("2026-09-14T12:00:00Z"),
      }),
    ).toMatchObject({
      startsAt: "2026-09-21T09:00:00.000Z",
      endsAt: "2026-09-21T10:00:00.000Z",
      rescheduled: true,
    });

    // An unusable timezone cannot re-anchor; the instants stay verbatim.
    expect(
      selectionFromRecommendation(
        recommendation,
        { ...laEvent, timezone: "Moon/Base" },
        { now },
      ),
    ).toMatchObject({
      startsAt: "2026-03-01T10:30:00Z",
      endsAt: "2026-03-01T11:30:00Z",
      rescheduled: false,
    });
  });
});
