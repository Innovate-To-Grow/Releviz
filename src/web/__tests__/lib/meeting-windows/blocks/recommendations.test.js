import { recommendationBlocks } from "@/lib/meetingWindows";
import {
  weeklyColumns,
  dateColumns,
} from "@/__tests__/lib/meeting-windows/fixtures/columns";
import { apiDateRecommendation } from "@/__tests__/lib/meeting-windows/fixtures/recommendations";
import { nineDateEvent } from "@/__tests__/lib/meeting-windows/fixtures/events";

describe("recommendationBlocks", () => {
  const best = {
    rank: 1,
    channel: "inperson",
    groupKey: "weekday:1",
    weekday: 1,
    slotIndices: [0, 1],
    suggestedStartsAt: "2026-09-07T09:00:00Z",
    suggestedEndsAt: "2026-09-07T10:00:00Z",
  };

  const saturdayNight = {
    rank: 2,
    channel: "inperson",
    groupKey: "weekday:6",
    weekday: 6,
    slotIndices: [9, 10],
    suggestedStartsAt: "2026-09-12T23:30:00Z",
    suggestedEndsAt: "2026-09-13T00:30:00Z",
  };

  const virtual = {
    rank: 3,
    channel: "virtual",
    groupKey: "weekday:1",
    weekday: 1,
    slotIndices: [2, 3],
  };

  const legacy = {
    rank: 4,
    channel: "inperson",
    startsAt: "2026-09-14T09:00:00Z",
    endsAt: "2026-09-14T10:00:00Z",
  };

  const otherGroup = {
    rank: 5,
    channel: "inperson",
    groupKey: "weekday:2",
    weekday: 2,
    slotIndices: [0, 1],
  };

  const keyless = { rank: 6, channel: "inperson", slotIndices: [4, 5] };

  const recommendations = [
    best,
    saturdayNight,
    virtual,
    legacy,
    otherGroup,
    keyless,
  ];

  test("draws every ranked window of the channel on the visible columns, week after week", () => {
    const thisWeek = recommendationBlocks(
      recommendations,
      weeklyColumns("2026-09-13"),
      "inperson",
    );

    expect(thisWeek).toEqual([
      {
        key: "1:weekday:1:2026-09-14",
        rank: 1,
        best: true,
        columnIndex: 0,
        row: 0,
        span: 2,
        recommendation: best,
      },
      {
        key: "2:weekday:6:2026-09-19",
        rank: 2,
        best: false,
        columnIndex: 2,
        row: 1,
        span: 2,
        recommendation: saturdayNight,
      },
      {
        key: "6:weekday:3:2026-09-16",
        rank: 6,
        best: false,
        columnIndex: 1,
        row: 0,
        span: 2,
        recommendation: keyless,
      },
    ]);

    const nextWeek = recommendationBlocks(
      recommendations,
      weeklyColumns("2026-09-20"),
      "inperson",
    );
    expect(nextWeek.map((block) => block.key)).toEqual([
      "1:weekday:1:2026-09-21",
      "2:weekday:6:2026-09-26",
      "6:weekday:3:2026-09-23",
    ]);
  });

  test("filters by channel and copes with missing input", () => {
    const columns = weeklyColumns("2026-09-13");
    expect(recommendationBlocks(recommendations, columns, "virtual")).toEqual([
      {
        key: "3:weekday:1:2026-09-14",
        rank: 3,
        best: false,
        columnIndex: 0,
        row: 2,
        span: 2,
        recommendation: virtual,
      },
    ]);
    expect(recommendationBlocks(null, columns, "inperson")).toEqual([]);
    expect(recommendationBlocks(recommendations, [], "inperson")).toEqual([]);
    expect(
      recommendationBlocks(
        [{ rank: 9, channel: "inperson", slotIndices: [] }],
        columns,
        "inperson",
      ),
    ).toEqual([]);

    // Date columns: blocks land on the column that owns the slot index.
    const dateBlocks = recommendationBlocks(
      [
        {
          ...apiDateRecommendation,
          groupKey: "date:2026-08-23",
          slotIndices: [13, 14],
        },
      ],
      dateColumns(nineDateEvent),
      "inperson",
    );
    expect(dateBlocks).toEqual([
      expect.objectContaining({ columnIndex: 3, row: 1, span: 2, best: true }),
    ]);
  });
});
