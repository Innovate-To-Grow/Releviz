import {
  selectionFromWindow,
  selectionMatchesRecommendation,
} from "@/lib/meetingWindows";
import {
  thursday,
  durationSlots,
} from "@/__tests__/lib/meeting-windows/fixtures/dated-window";
import {
  perSlotResults,
  apiDateRecommendation,
  staleWeeklyRecommendation,
} from "@/__tests__/lib/meeting-windows/fixtures/recommendations";
import {
  dateEvent,
  weeklyEvent,
} from "@/__tests__/lib/meeting-windows/fixtures/events";
import {
  localeDateTime,
  DATE_LABEL_OPTIONS,
} from "@/__tests__/lib/meeting-windows/fixtures/clock";
import { weeklyColumns } from "@/__tests__/lib/meeting-windows/fixtures/columns";

// --- selectionFromWindow ----------------------------------------------------

describe("selectionFromWindow", () => {
  test("attaches the ranked recommendation that covers the clicked window", () => {
    const selection = selectionFromWindow({
      column: thursday,
      row: 0,
      k: durationSlots,
      channel: "inperson",
      results: perSlotResults,
      event: dateEvent,
      recommendations: [apiDateRecommendation],
    });

    expect(selection).toMatchObject({
      channel: "inperson",
      startsAt: "2026-08-20T09:00:00+00:00",
      endsAt: "2026-08-20T10:00:00+00:00",
      slotIndices: [0, 1],
      groupKey: "date:2026-08-20",
      label: "2026-08-20 09:00–10:00",
      source: "calendar",
      recommendation: apiDateRecommendation,
      rescheduled: false,
      metrics: {
        exact: true,
        weighted: 0.9,
        unweighted: 0.8,
        rank: 1,
        fullyAvailableParticipantTotal: 700,
      },
    });
    expect(
      selectionMatchesRecommendation(selection, apiDateRecommendation),
    ).toBe(true);
  });

  test("builds a custom window with the lowest per-slot shares", () => {
    const selection = selectionFromWindow({
      column: thursday,
      row: 1,
      k: durationSlots,
      channel: "inperson",
      results: perSlotResults,
      event: dateEvent,
      recommendations: [apiDateRecommendation],
    });

    expect(selection).toEqual({
      channel: "inperson",
      startsAt: "2026-08-20T09:30:00+00:00",
      endsAt: "2026-08-20T10:30:00+00:00",
      slotIndices: [1, 2],
      groupKey: "date:2026-08-20",
      label: "2026-08-20 09:30–10:30",
      dateLabel: localeDateTime(
        "2026-08-20T09:30:00Z",
        "UTC",
        DATE_LABEL_OPTIONS,
      ),
      source: "calendar",
      recommendation: null,
      rescheduled: false,
      metrics: { exact: false, weighted: 0.7, unweighted: 0.4 },
    });
    expect(
      selectionMatchesRecommendation(selection, apiDateRecommendation),
    ).toBe(false);
  });

  test("ignores recommendations on another channel or another instant", () => {
    const virtual = { ...apiDateRecommendation, channel: "virtual" };
    const otherChannel = selectionFromWindow({
      column: thursday,
      row: 0,
      k: durationSlots,
      channel: "inperson",
      results: null,
      event: dateEvent,
      recommendations: [virtual],
    });
    expect(otherChannel).toMatchObject({
      recommendation: null,
      metrics: { exact: false, weighted: null, unweighted: null },
      label: "2026-08-20 09:00–10:00",
    });

    // Weekly recommendation for another week: same indices, different instant.
    const [monday] = weeklyColumns("2026-09-13");
    const otherWeek = selectionFromWindow({
      column: monday,
      row: 0,
      k: durationSlots,
      channel: "inperson",
      results: perSlotResults,
      event: weeklyEvent,
      recommendations: [staleWeeklyRecommendation],
    });
    expect(otherWeek).toMatchObject({
      startsAt: "2026-09-14T09:00:00.000Z",
      endsAt: "2026-09-14T10:00:00.000Z",
      groupKey: "weekday:1",
      label: "Mon 09:00–10:00",
      recommendation: null,
      metrics: { exact: false, weighted: 0.8, unweighted: 0.5 },
    });

    const sameWeek = selectionFromWindow({
      column: weeklyColumns("2026-09-06")[0],
      row: 0,
      k: durationSlots,
      channel: "inperson",
      results: perSlotResults,
      event: weeklyEvent,
      recommendations: [staleWeeklyRecommendation],
    });
    expect(sameWeek).toMatchObject({
      startsAt: "2026-09-07T09:00:00.000Z",
      recommendation: staleWeeklyRecommendation,
      metrics: { exact: true, weighted: 0.75 },
    });
  });
});
