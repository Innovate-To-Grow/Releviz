/**
 * @jest-environment jsdom
 */

import "@testing-library/jest-dom";

import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import {
  resetCalendar,
  renderCalendar,
  columnHeaders,
  cell,
} from "@/__tests__/components/calendar/support/calendar";
import { dateEvent } from "@/__tests__/components/calendar/support/calendar-events";

describe("MeetingCalendar", () => {
  beforeEach(resetCalendar);

  test("keeps both fall-back fold slots pickable with verbatim instants and distinct labels", async () => {
    // API geometry for Los Angeles 2026-11-01 00:00–03:00 in half-hour
    // slots: 01:00 and 01:30 happen twice (PDT, then PST), so the date has
    // eight real slots; the day before has six.
    const utc = (hour, minute) =>
      `2026-11-01T${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}:00+00:00`;
    const foldSlots = [
      ["00:00", "00:30", "-07:00", utc(7, 0), utc(7, 30)],
      ["00:30", "01:00", "-07:00", utc(7, 30), utc(8, 0)],
      ["01:00", "01:30", "-07:00", utc(8, 0), utc(8, 30)],
      ["01:30", "01:00", "-07:00", utc(8, 30), utc(9, 0)],
      ["01:00", "01:30", "-08:00", utc(9, 0), utc(9, 30)],
      ["01:30", "02:00", "-08:00", utc(9, 30), utc(10, 0)],
      ["02:00", "02:30", "-08:00", utc(10, 0), utc(10, 30)],
      ["02:30", "03:00", "-08:00", utc(10, 30), utc(11, 0)],
    ].map(([localStart, localEnd, startOffset, startsAt, endsAt], offset) => ({
      index: 6 + offset,
      localStart,
      localEnd,
      startDayOffset: 0,
      endDayOffset: 0,
      startsAt,
      endsAt,
      startOffset,
      endOffset: offset === 3 ? "-08:00" : startOffset,
      fold: startOffset === "-08:00" ? 1 : 0,
    }));
    const ordinarySlots = [
      "00:00",
      "00:30",
      "01:00",
      "01:30",
      "02:00",
      "02:30",
    ].map((localStart, offset) => ({
      index: offset,
      localStart,
      localEnd: ["00:30", "01:00", "01:30", "02:00", "02:30", "03:00"][offset],
      startDayOffset: 0,
      endDayOffset: 0,
      startsAt: `2026-10-31T${String(7 + Math.floor(offset / 2)).padStart(2, "0")}:${offset % 2 ? "30" : "00"}:00+00:00`,
      endsAt: `2026-10-31T${String(7 + Math.floor((offset + 1) / 2)).padStart(2, "0")}:${(offset + 1) % 2 ? "30" : "00"}:00+00:00`,
      startOffset: "-07:00",
      endOffset: "-07:00",
      fold: 0,
    }));
    const foldEvent = {
      ...dateEvent,
      timezone: "America/Los_Angeles",
      slotGroups: [
        { key: "date:2026-10-31", date: "2026-10-31", slots: ordinarySlots },
        { key: "date:2026-11-01", date: "2026-11-01", slots: foldSlots },
      ],
    };
    const { onSelect } = renderCalendar({
      event: foldEvent,
      results: null,
      now: Date.parse("2026-10-01T00:00:00Z"),
    });

    expect(columnHeaders()).toEqual(["Sat, Oct 31", "Sun, Nov 1"]);
    // Both 1:00 AM slots start a window; their labels carry the offset.
    expect(cell(8)).toHaveAttribute("data-state", "startable");
    expect(cell(10)).toHaveAttribute("data-state", "startable");
    expect(cell(8).getAttribute("title")).toContain(
      "1:00 AM – 1:30 AM (UTC-07:00)",
    );
    expect(cell(10).getAttribute("title")).toContain(
      "1:00 AM – 1:30 AM (UTC-08:00)",
    );
    expect(cell(2).getAttribute("title")).toContain("1:00 AM – 1:30 AM\n");
    expect(cell(2).getAttribute("title")).not.toContain("(UTC");
    // The ordinary column is shorter: its last two rows are empty cells.
    const rows = within(screen.getByRole("grid")).getAllByRole("row");
    expect(rows).toHaveLength(9);
    expect(
      document.querySelectorAll(".meeting-calendar__cell--empty"),
    ).toHaveLength(2);

    await userEvent.click(cell(10));
    expect(onSelect).toHaveBeenCalledWith(
      expect.objectContaining({
        startsAt: utc(9, 0),
        endsAt: utc(10, 0),
        slotIndices: [10, 11],
        groupKey: "date:2026-11-01",
        label: "2026-11-01 01:00–02:00",
      }),
    );
    await userEvent.click(cell(8));
    expect(onSelect).toHaveBeenLastCalledWith(
      expect.objectContaining({
        startsAt: utc(8, 0),
        endsAt: utc(9, 0),
        slotIndices: [8, 9],
      }),
    );
  });
});
