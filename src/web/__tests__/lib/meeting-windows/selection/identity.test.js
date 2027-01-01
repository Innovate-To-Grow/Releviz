import {
  selectionFromRecommendation,
  selectionFromWindow,
  selectionKey,
  selectionMatchesRecommendation,
} from "@/lib/meetingWindows";
import {
  apiDateRecommendation,
  staleWeeklyRecommendation,
  perSlotResults,
} from "@/__tests__/lib/meeting-windows/fixtures/recommendations";
import { weeklyEvent } from "@/__tests__/lib/meeting-windows/fixtures/events";
import { weeklyColumns } from "@/__tests__/lib/meeting-windows/fixtures/columns";
import {
  localeDateTime,
  DATE_LABEL_OPTIONS,
} from "@/__tests__/lib/meeting-windows/fixtures/clock";

// --- keys -------------------------------------------------------------------

describe("selectionKey and selectionMatchesRecommendation", () => {
  test("keys a selection by channel and parsed instants", () => {
    expect(
      selectionKey({
        channel: "inperson",
        startsAt: "2026-09-14T09:00:00Z",
        endsAt: "2026-09-14T10:00:00Z",
      }),
    ).toBe("inperson|1789376400000|1789380000000");
    expect(
      selectionKey({
        channel: "inperson",
        startsAt: "2026-09-14T09:00:00.000+00:00",
        endsAt: "2026-09-14T10:00:00.000Z",
      }),
    ).toBe("inperson|1789376400000|1789380000000");
    expect(selectionKey(null)).toBeNull();
    expect(selectionKey({ channel: "inperson" })).toBeNull();
  });

  test("matches recommendations by channel and instants regardless of formatting", () => {
    const selection = {
      channel: "inperson",
      startsAt: "2026-08-20T09:00:00.000Z",
      endsAt: "2026-08-20T10:00:00.000Z",
    };
    expect(
      selectionMatchesRecommendation(selection, apiDateRecommendation),
    ).toBe(true);
    expect(
      selectionMatchesRecommendation(selection, {
        channel: "inperson",
        startsAt: "2026-08-20T09:00:00+00:00",
        endsAt: "2026-08-20T10:00:00+00:00",
      }),
    ).toBe(true);
    expect(
      selectionMatchesRecommendation(
        { ...selection, channel: "virtual" },
        apiDateRecommendation,
      ),
    ).toBe(false);
    expect(
      selectionMatchesRecommendation(
        { ...selection, endsAt: "2026-08-20T10:30:00Z" },
        apiDateRecommendation,
      ),
    ).toBe(false);
    expect(selectionMatchesRecommendation(null, apiDateRecommendation)).toBe(
      false,
    );
    expect(selectionMatchesRecommendation(selection, null)).toBe(false);
  });

  test("keeps a rescheduled ranked choice matched but not a calendar pick in a later week", () => {
    const now = Date.parse("2026-09-14T12:00:00Z"); // Monday, after 09:00
    const chosen = selectionFromRecommendation(
      staleWeeklyRecommendation,
      weeklyEvent,
      { now },
    );
    expect(chosen).toMatchObject({
      startsAt: "2026-09-21T09:00:00.000Z",
      rescheduled: true,
    });
    // The organizer chose this ranked window; moving it to the next
    // occurrence does not make it a different window.
    expect(
      selectionMatchesRecommendation(chosen, staleWeeklyRecommendation),
    ).toBe(true);
    expect(
      selectionMatchesRecommendation(chosen, {
        ...staleWeeklyRecommendation,
        slotIndices: [1, 2],
      }),
    ).toBe(false);
    expect(
      selectionMatchesRecommendation(chosen, {
        ...staleWeeklyRecommendation,
        channel: "virtual",
      }),
    ).toBe(false);
    expect(
      selectionMatchesRecommendation(chosen, {
        ...staleWeeklyRecommendation,
        groupKey: "weekday:3",
      }),
    ).toBe(false);

    // Clicking the same weekday and time on the calendar a week later is a
    // custom window with a concrete date, even when its instants coincide
    // with the rescheduled occurrence.
    const laterWeek = selectionFromWindow({
      column: weeklyColumns("2026-09-20")[0],
      row: 0,
      k: 2,
      channel: "inperson",
      results: perSlotResults,
      event: weeklyEvent,
      recommendations: [staleWeeklyRecommendation],
    });
    expect(laterWeek).toMatchObject({
      startsAt: "2026-09-21T09:00:00.000Z",
      endsAt: "2026-09-21T10:00:00.000Z",
      recommendation: null,
      rescheduled: false,
      dateLabel: localeDateTime(
        "2026-09-21T09:00:00Z",
        "UTC",
        DATE_LABEL_OPTIONS,
      ),
      metrics: { exact: false },
    });
    expect(selectionKey(laterWeek)).toBe(selectionKey(chosen));
    expect(
      selectionMatchesRecommendation(laterWeek, staleWeeklyRecommendation),
    ).toBe(false);
  });
});
