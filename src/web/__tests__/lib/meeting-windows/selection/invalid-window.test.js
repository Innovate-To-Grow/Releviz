import { selectionFromWindow } from "@/lib/meetingWindows";
import {
  thursday,
  durationSlots,
} from "@/__tests__/lib/meeting-windows/fixtures/dated-window";
import {
  perSlotResults,
  staleWeeklyRecommendation,
} from "@/__tests__/lib/meeting-windows/fixtures/recommendations";
import {
  dateEvent,
  blockedWeeklyEvent,
  weeklyEvent,
} from "@/__tests__/lib/meeting-windows/fixtures/events";
import {
  weeklyColumns,
  laSundayEvent,
} from "@/__tests__/lib/meeting-windows/fixtures/columns";
import {
  utcResolver,
  laResolver,
  LA,
} from "@/__tests__/lib/meeting-windows/fixtures/clock";

describe("selectionFromWindow", () => {
  test("returns null for tail rows, blocked windows and daylight-saving gaps", () => {
    expect(
      selectionFromWindow({
        column: thursday,
        row: 3,
        k: durationSlots,
        channel: "inperson",
        results: perSlotResults,
        event: dateEvent,
      }),
    ).toBeNull();

    // Monday 09:30 is blocked: the ranked 09:00 window runs into it, while
    // the 10:00 window after it is still a plain calendar pick.
    const [blockedMonday] = weeklyColumns(
      "2026-09-06",
      utcResolver,
      blockedWeeklyEvent({ "weekday:1": [1] }),
    );
    expect(
      selectionFromWindow({
        column: blockedMonday,
        row: 0,
        k: durationSlots,
        channel: "inperson",
        results: perSlotResults,
        event: weeklyEvent,
        recommendations: [staleWeeklyRecommendation],
      }),
    ).toBeNull();
    expect(
      selectionFromWindow({
        column: blockedMonday,
        row: 2,
        k: durationSlots,
        channel: "inperson",
        results: perSlotResults,
        event: weeklyEvent,
        recommendations: [staleWeeklyRecommendation],
      }),
    ).toMatchObject({
      slotIndices: [2, 3],
      startsAt: "2026-09-07T10:00:00.000Z",
      recommendation: null,
      source: "calendar",
    });

    const [gapColumn] = weeklyColumns(
      "2026-03-08",
      laResolver,
      laSundayEvent(["01:00", "02:00", "03:00", "04:00"]),
    );
    expect(
      selectionFromWindow({
        column: gapColumn,
        row: 0,
        k: 2,
        channel: "inperson",
        results: null,
        event: { timezone: LA },
      }),
    ).toBeNull();
    expect(
      selectionFromWindow({
        column: gapColumn,
        row: 0,
        k: 0,
        channel: "inperson",
        results: null,
        event: { timezone: LA },
      }),
    ).toBeNull();
  });
});
