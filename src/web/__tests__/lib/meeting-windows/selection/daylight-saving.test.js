import { selectionFromRecommendation } from "@/lib/meetingWindows";
import { laSundayEvent } from "@/__tests__/lib/meeting-windows/fixtures/columns";
import { staleWeeklyRecommendation } from "@/__tests__/lib/meeting-windows/fixtures/recommendations";

describe("selectionFromRecommendation", () => {
  test("validates every boundary of the window while re-anchoring, like the API's weekly search", () => {
    // Sunday 00:00–05:00 in hourly slots; the ranked window 00:00–03:00 has
    // valid ends on 2026-03-08 (00:00 PST, 03:00 PDT) but its 02:00 boundary
    // is the missing hour, so the API skips that Sunday.
    const event = laSundayEvent([
      "00:00",
      "01:00",
      "02:00",
      "03:00",
      "04:00",
      "05:00",
    ]);
    const recommendation = {
      ...staleWeeklyRecommendation,
      groupKey: "weekday:0",
      weekday: 0,
      slotIndices: [0, 1, 2],
      localStart: "00:00",
      localEnd: "03:00",
      suggestedStartsAt: "2026-03-01T08:00:00Z",
      suggestedEndsAt: "2026-03-01T11:00:00Z",
    };
    const now = Date.parse("2026-03-02T00:00:00Z");
    expect(
      selectionFromRecommendation(recommendation, event, { now }),
    ).toMatchObject({
      startsAt: "2026-03-15T07:00:00.000Z",
      endsAt: "2026-03-15T10:00:00.000Z",
      rescheduled: true,
    });

    // Fall back: 01:00 happens twice on 2026-11-01, so the window that ends
    // at 03:00 moves to the following Sunday even though 00:00 and 03:00 are
    // both unambiguous.
    expect(
      selectionFromRecommendation(
        {
          ...recommendation,
          suggestedStartsAt: "2026-10-25T07:00:00Z",
          suggestedEndsAt: "2026-10-25T10:00:00Z",
        },
        event,
        { now: Date.parse("2026-10-26T00:00:00Z") },
      ),
    ).toMatchObject({
      startsAt: "2026-11-08T08:00:00.000Z",
      endsAt: "2026-11-08T11:00:00.000Z",
      rescheduled: true,
    });

    // Slots the event no longer has fall back to the recommendation's own
    // start and end.
    expect(
      selectionFromRecommendation(
        { ...recommendation, slotIndices: [40, 41, 42] },
        event,
        { now },
      ),
    ).toMatchObject({
      startsAt: "2026-03-08T08:00:00.000Z",
      endsAt: "2026-03-08T10:00:00.000Z",
      rescheduled: true,
    });
  });
});
