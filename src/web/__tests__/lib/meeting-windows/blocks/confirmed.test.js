import { confirmedBlock } from "@/lib/meetingWindows";
import {
  weeklyColumns,
  dateColumns,
} from "@/__tests__/lib/meeting-windows/fixtures/columns";
import { dateEvent } from "@/__tests__/lib/meeting-windows/fixtures/events";

describe("confirmedBlock", () => {
  test("spans from the confirmed start to the boundary that ends the meeting", () => {
    const columns = weeklyColumns("2026-09-13");
    expect(
      confirmedBlock(
        {
          startsAt: "2026-09-14T09:30:00Z",
          endsAt: "2026-09-14T11:00:00Z",
          channel: "inperson",
        },
        columns,
      ),
    ).toEqual({ columnIndex: 0, row: 1, span: 3, channel: "inperson" });
    expect(
      confirmedBlock(
        { startsAt: "2026-09-19T23:30:00Z", endsAt: "2026-09-20T00:30:00Z" },
        columns,
      ),
    ).toEqual({ columnIndex: 2, row: 1, span: 2, channel: null });
    expect(
      confirmedBlock(
        {
          startsAt: "2026-08-20T09:00:00Z",
          endsAt: "2026-08-20T10:00:00Z",
          channel: "inperson",
        },
        dateColumns(dateEvent),
      ),
    ).toEqual({ columnIndex: 0, row: 0, span: 2, channel: "inperson" });
  });

  test("returns null when the meeting is absent, elsewhere or not slot-aligned", () => {
    const columns = weeklyColumns("2026-09-13");
    expect(confirmedBlock(null, columns)).toBeNull();
    expect(
      confirmedBlock({ startsAt: "2026-09-14T09:30:00Z" }, columns),
    ).toBeNull();
    expect(
      confirmedBlock(
        { startsAt: "2026-09-21T09:30:00Z", endsAt: "2026-09-21T11:00:00Z" },
        columns,
      ),
    ).toBeNull();
    expect(
      confirmedBlock(
        { startsAt: "2026-09-14T09:30:00Z", endsAt: "2026-09-14T11:15:00Z" },
        columns,
      ),
    ).toBeNull();
  });
});
