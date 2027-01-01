import { cellState, windowAt } from "@/lib/meetingWindows";
import {
  weeklyColumns,
  laSundayEvent,
} from "@/__tests__/lib/meeting-windows/fixtures/columns";
import {
  utcResolver,
  laResolver,
} from "@/__tests__/lib/meeting-windows/fixtures/clock";
import { blockedWeeklyEvent } from "@/__tests__/lib/meeting-windows/fixtures/events";
import {
  k,
  before,
} from "@/__tests__/lib/meeting-windows/fixtures/weekly-window";

describe("windowAt and cellState", () => {
  test("refuses every window that touches an organizer-blocked slot", () => {
    // Monday 10:00–10:30 (row 2) is blocked: the 09:30 window starts open but
    // runs into the block, and the 10:00 window starts on it.
    const [blockedMonday] = weeklyColumns(
      "2026-09-13",
      utcResolver,
      blockedWeeklyEvent({ "weekday:1": [2] }),
    );
    expect(blockedMonday.slots.map((candidate) => candidate.blocked)).toEqual([
      false,
      false,
      true,
      false,
    ]);
    expect(windowAt(blockedMonday, 0, k)).toEqual({
      slotIndices: [0, 1],
      startsAt: "2026-09-14T09:00:00.000Z",
      endsAt: "2026-09-14T10:00:00.000Z",
      error: null,
    });
    expect(windowAt(blockedMonday, 1, k)).toEqual({
      slotIndices: null,
      startsAt: null,
      endsAt: null,
      error: "blocked",
    });
    expect(windowAt(blockedMonday, 2, k).error).toBe("blocked");
    expect(windowAt(blockedMonday, 3, k).error).toBe("tail");
    expect(
      [0, 1, 2, 3].map((row) =>
        cellState({ column: blockedMonday, row, k, now: before }),
      ),
    ).toEqual(["startable", "blocked", "blocked", "tail"]);

    // A block on the last row wins over "tail", and a block anywhere in the
    // window wins over "past".
    const [tailBlocked] = weeklyColumns(
      "2026-09-13",
      utcResolver,
      blockedWeeklyEvent({ "weekday:1": [3] }),
    );
    expect(windowAt(tailBlocked, 3, k).error).toBe("blocked");
    expect(windowAt(tailBlocked, 2, k).error).toBe("blocked");
    expect(
      [0, 1, 2, 3].map((row) =>
        cellState({
          column: tailBlocked,
          row,
          k,
          now: Date.parse("2026-09-14T12:00:00Z"),
        }),
      ),
    ).toEqual(["past", "past", "blocked", "blocked"]);
    expect(windowAt(tailBlocked, -1, k).error).toBe("tail");

    // ...and over a daylight-saving gap inside the same window (Los Angeles
    // has no 02:00 on 2026-03-08; the 01:00 slot is blocked).
    const gapEvent = laSundayEvent([
      "00:00",
      "01:00",
      "02:00",
      "03:00",
      "04:00",
    ]);
    gapEvent.slotGroups[0].slots[1].blocked = true;
    const [gapColumn] = weeklyColumns("2026-03-08", laResolver, gapEvent);
    expect(
      [0, 1, 2, 3].map((row) =>
        cellState({
          column: gapColumn,
          row,
          k: 2,
          now: Date.parse("2026-03-01T00:00:00Z"),
        }),
      ),
    ).toEqual(["blocked", "blocked", "dst", "tail"]);

    // An unusable duration is still reported first.
    expect(windowAt(blockedMonday, 2, 0).error).toBe("invalid-duration");
    expect(
      cellState({ column: blockedMonday, row: 2, k: 0, now: before }),
    ).toBe("invalid-duration");
  });
});
