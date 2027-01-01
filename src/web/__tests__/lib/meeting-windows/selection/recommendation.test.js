import { selectionFromRecommendation } from "@/lib/meetingWindows";
import { apiDateRecommendation } from "@/__tests__/lib/meeting-windows/fixtures/recommendations";
import {
  dateEvent,
  legacyEvent,
} from "@/__tests__/lib/meeting-windows/fixtures/events";
import {
  localeDateTime,
  DATE_LABEL_OPTIONS,
  LA,
} from "@/__tests__/lib/meeting-windows/fixtures/clock";

// --- selectionFromRecommendation --------------------------------------------

describe("selectionFromRecommendation", () => {
  test("keeps an API recommendation's instants verbatim with exact metrics", () => {
    const selection = selectionFromRecommendation(
      apiDateRecommendation,
      dateEvent,
      { now: Date.parse("2026-08-01T00:00:00Z") },
    );

    expect(selection).toEqual({
      channel: "inperson",
      startsAt: "2026-08-20T09:00:00Z",
      endsAt: "2026-08-20T10:00:00Z",
      slotIndices: [0, 1],
      groupKey: "date:2026-08-20",
      label: "2026-08-20 09:00–10:00",
      dateLabel: localeDateTime(
        "2026-08-20T09:00:00Z",
        "UTC",
        DATE_LABEL_OPTIONS,
      ),
      source: "recommendation",
      recommendation: apiDateRecommendation,
      rescheduled: false,
      metrics: {
        exact: true,
        weighted: 0.9,
        unweighted: 0.8,
        rank: 1,
        fullyAvailableParticipantTotal: 700,
        partiallyAvailableParticipantTotal: 4,
        unavailableParticipantTotal: 2,
      },
    });
    expect(selection.slotIndices).not.toBe(apiDateRecommendation.slotIndices);
    expect(selectionFromRecommendation(null, dateEvent)).toBeNull();
  });

  test("accepts legacy recommendations that only carry instants", () => {
    const legacy = {
      channel: "virtual",
      startsAt: "2026-08-20T09:00:00Z",
      endsAt: "2026-08-20T10:00:00Z",
      label: "Thursday 9:00 AM",
      weightedScore: 0.65,
    };
    const selection = selectionFromRecommendation(legacy, legacyEvent, {
      now: Date.parse("2026-09-14T12:00:00Z"),
    });

    expect(selection).toMatchObject({
      channel: "virtual",
      startsAt: "2026-08-20T09:00:00Z",
      endsAt: "2026-08-20T10:00:00Z",
      slotIndices: null,
      groupKey: null,
      label: "Thursday 9:00 AM",
      source: "recommendation",
      recommendation: legacy,
      rescheduled: false,
      metrics: {
        exact: true,
        weighted: 0.65,
        unweighted: null,
        rank: null,
        fullyAvailableParticipantTotal: null,
        partiallyAvailableParticipantTotal: null,
        unavailableParticipantTotal: null,
      },
    });

    // Without a label the start instant is described in the event timezone.
    const unlabeled = selectionFromRecommendation(
      { channel: "inperson", startsAt: "2026-08-21T06:30:00Z" },
      { timezone: LA },
    );
    expect(unlabeled.label).toBe(
      localeDateTime("2026-08-21T06:30:00Z", LA, {
        weekday: "short",
        hour: "numeric",
        minute: "2-digit",
      }),
    );
    expect(unlabeled.label).toMatch(/^Thu,? 11:30 PM$/);
  });
});
