import { selectionBlock } from "@/lib/meetingWindows";
import {
  weeklyColumns,
  dateColumns,
} from "@/__tests__/lib/meeting-windows/fixtures/columns";
import { nineDateEvent } from "@/__tests__/lib/meeting-windows/fixtures/events";

describe("selectionBlock", () => {
  test("locates a weekly selection only on the week whose instants match", () => {
    const selection = {
      channel: "inperson",
      startsAt: "2026-09-21T09:00:00Z",
      endsAt: "2026-09-21T10:00:00Z",
      slotIndices: [0, 1],
      groupKey: "weekday:1",
    };
    expect(selectionBlock(selection, weeklyColumns("2026-09-20"))).toEqual({
      columnIndex: 0,
      row: 0,
      span: 2,
    });
    expect(selectionBlock(selection, weeklyColumns("2026-09-13"))).toBeNull();

    const overnight = {
      ...selection,
      startsAt: "2026-09-19T23:30:00.000Z",
      endsAt: "2026-09-20T00:30:00.000Z",
      slotIndices: [9, 10],
      groupKey: "weekday:6",
    };
    expect(selectionBlock(overnight, weeklyColumns("2026-09-13"))).toEqual({
      columnIndex: 2,
      row: 1,
      span: 2,
    });

    // A mismatched group key hides the block even when the index exists.
    expect(
      selectionBlock(
        { ...selection, groupKey: "weekday:3" },
        weeklyColumns("2026-09-20"),
      ),
    ).toBeNull();
    expect(selectionBlock(null, weeklyColumns("2026-09-20"))).toBeNull();
    expect(
      selectionBlock(
        { ...selection, slotIndices: null },
        weeklyColumns("2026-09-20"),
      ),
    ).toBeNull();
  });

  test("locates a date selection by slot index on its page", () => {
    const selection = {
      channel: "inperson",
      startsAt: "2026-08-27T10:00:00Z",
      endsAt: "2026-08-27T11:00:00Z",
      slotIndices: [30, 31],
      groupKey: "date:2026-08-27",
    };
    expect(selectionBlock(selection, dateColumns(nineDateEvent, 1))).toEqual({
      columnIndex: 0,
      row: 2,
      span: 2,
    });
    expect(selectionBlock(selection, dateColumns(nineDateEvent, 0))).toBeNull();
    expect(
      selectionBlock(
        { ...selection, groupKey: null },
        dateColumns(nineDateEvent, 1),
      ),
    ).toEqual({ columnIndex: 0, row: 2, span: 2 });
  });
});
