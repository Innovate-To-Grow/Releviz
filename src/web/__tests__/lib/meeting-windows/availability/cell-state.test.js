import { cellState, windowAt, windowSlotCount } from "@/lib/meetingWindows";
import {
  k,
  monday,
  saturday,
  before,
} from "@/__tests__/lib/meeting-windows/fixtures/weekly-window";
import {
  laSundayEvent,
  weeklyColumns,
} from "@/__tests__/lib/meeting-windows/fixtures/columns";
import { laResolver } from "@/__tests__/lib/meeting-windows/fixtures/clock";

// --- windowAt / cellState ---------------------------------------------------

describe("windowAt and cellState", () => {
  test("returns the slot indices and instants of a startable window", () => {
    expect(k).toBe(2);
    expect(windowAt(monday, 0, k)).toEqual({
      slotIndices: [0, 1],
      startsAt: "2026-09-14T09:00:00.000Z",
      endsAt: "2026-09-14T10:00:00.000Z",
      error: null,
    });
    expect(windowAt(monday, 2, k)).toEqual({
      slotIndices: [2, 3],
      startsAt: "2026-09-14T10:00:00.000Z",
      endsAt: "2026-09-14T11:00:00.000Z",
      error: null,
    });
    // An overnight window ends on the next calendar day.
    expect(windowAt(saturday, 1, k)).toEqual({
      slotIndices: [9, 10],
      startsAt: "2026-09-19T23:30:00.000Z",
      endsAt: "2026-09-20T00:30:00.000Z",
      error: null,
    });
    expect(cellState({ column: monday, row: 0, k, now: before })).toBe(
      "startable",
    );
    expect(cellState({ column: monday, row: 2, k, now: null })).toBe(
      "startable",
    );
  });

  test("marks the tail rows, past starts and invalid durations", () => {
    expect(windowAt(monday, 3, k)).toEqual({
      slotIndices: null,
      startsAt: null,
      endsAt: null,
      error: "tail",
    });
    expect(windowAt(monday, -1, k).error).toBe("tail");
    expect(cellState({ column: monday, row: 3, k, now: before })).toBe("tail");

    expect(
      cellState({
        column: monday,
        row: 0,
        k,
        now: Date.parse("2026-09-14T09:00:01Z"),
      }),
    ).toBe("past");
    // A window starting exactly now is still pickable.
    expect(
      cellState({
        column: monday,
        row: 0,
        k,
        now: Date.parse("2026-09-14T09:00:00Z"),
      }),
    ).toBe("startable");
    expect(
      cellState({
        column: monday,
        row: 1,
        k,
        now: Date.parse("2026-09-14T09:15:00Z"),
      }),
    ).toBe("startable");

    expect(windowAt(monday, 0, 0).error).toBe("invalid-duration");
    expect(cellState({ column: monday, row: 0, k: 0, now: before })).toBe(
      "invalid-duration",
    );
    expect(cellState({ column: monday, row: 3, k: NaN, now: before })).toBe(
      "invalid-duration",
    );
    expect(windowAt({ slots: monday.slots, boundaries: [] }, 0, k).error).toBe(
      "This slot cannot be resolved.",
    );
  });

  test("propagates a daylight-saving gap to every window that touches it", () => {
    const event = laSundayEvent([
      "00:00",
      "01:00",
      "02:00",
      "03:00",
      "04:00",
      "05:00",
    ]);
    const [gapColumn] = weeklyColumns("2026-03-08", laResolver, event);
    const two = windowSlotCount(event);
    expect(two).toBe(2);
    const now = Date.parse("2026-03-01T00:00:00Z");

    // Row 0 starts fine at 00:00 but its window would end at the missing 02:00.
    expect(
      [0, 1, 2, 3, 4].map((row) =>
        cellState({ column: gapColumn, row, k: two, now }),
      ),
    ).toEqual(["dst", "dst", "dst", "startable", "tail"]);
    expect(windowAt(gapColumn, 0, two).error).toMatch(/does not exist/);
    expect(windowAt(gapColumn, 3, two)).toEqual({
      slotIndices: [3, 4],
      startsAt: "2026-03-08T10:00:00.000Z",
      endsAt: "2026-03-08T12:00:00.000Z",
      error: null,
    });

    const [ordinary] = weeklyColumns("2026-03-15", laResolver, event);
    expect(
      [0, 1, 2, 3].map((row) =>
        cellState({ column: ordinary, row, k: two, now }),
      ),
    ).toEqual(["startable", "startable", "startable", "startable"]);
  });
});
