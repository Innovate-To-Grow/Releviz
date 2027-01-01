/**
 * @jest-environment jsdom
 */

import "@/__tests__/components/site/support/page-mocks";

import "@testing-library/jest-dom";

import { fireEvent, render } from "@testing-library/react";
import ScheduleGrid from "@/components/availability/ScheduleGrid";
import { resetInterface } from "@/__tests__/components/site/support/interface";

describe("small UI modules", () => {
  beforeEach(resetInterface);

  test("ScheduleGrid moves keyboard focus across rows, columns and the whole grid", () => {
    const painted = jest.fn();
    const slot = (index, localStart, localEnd) => ({
      index,
      localStart,
      localEnd,
      startDayOffset: 0,
      endDayOffset: 0,
    });
    const slotGroups = [
      {
        key: "weekday:1",
        label: "Mon",
        weekday: 1,
        slots: [slot(0, "09:00", "09:30"), slot(1, "09:30", "10:00")],
      },
      {
        key: "weekday:2",
        label: "Tue",
        weekday: 2,
        slots: [slot(2, "09:00", "09:30"), slot(3, "09:30", "10:00")],
      },
      {
        key: "weekday:3",
        label: "Wed",
        weekday: 3,
        slots: [slot(4, "09:00", "09:30")],
      },
    ];
    render(
      <ScheduleGrid
        schedule={Array(5).fill(0)}
        slotGroups={slotGroups}
        readOnly={false}
        onCellPaint={painted}
      />,
    );
    const cell = (index) =>
      document.querySelector(`[data-cell-idx='${index}']`);
    cell(0).focus();
    fireEvent.keyDown(cell(0), { key: "ArrowRight" });
    expect(cell(2)).toHaveFocus();
    fireEvent.keyDown(cell(2), { key: "ArrowDown" });
    expect(cell(3)).toHaveFocus();
    fireEvent.keyDown(cell(3), { key: "ArrowLeft" });
    expect(cell(1)).toHaveFocus();
    fireEvent.keyDown(cell(1), { key: "ArrowUp" });
    expect(cell(0)).toHaveFocus();
    fireEvent.keyDown(cell(0), { key: "End" });
    expect(cell(4)).toHaveFocus();
    fireEvent.keyDown(cell(4), { key: "Home" });
    expect(cell(0)).toHaveFocus();
    fireEvent.keyDown(cell(0), { key: "End", ctrlKey: true });
    expect(cell(4)).toHaveFocus();
    fireEvent.keyDown(cell(4), { key: "Home", ctrlKey: true });
    expect(cell(0)).toHaveFocus();
    // Edges and unrelated keys leave focus alone; Space paints.
    fireEvent.keyDown(cell(0), { key: "ArrowUp" });
    fireEvent.keyDown(cell(0), { key: "Tab" });
    expect(cell(0)).toHaveFocus();
    fireEvent.keyDown(cell(0), { key: " " });
    expect(painted).toHaveBeenCalledWith(
      0,
      expect.objectContaining({ phase: "keyboard", pointerType: "keyboard" }),
    );
    // A wider row has no cell beneath a short column's last row.
    cell(4).focus();
    fireEvent.keyDown(cell(4), { key: "ArrowDown" });
    expect(cell(4)).toHaveFocus();
  });

  test("ScheduleGrid picks the nearest cell when several lie in an arrow's direction", () => {
    // Three rows and three columns: every arrow press from the middle has two
    // candidates, so the nearest-first ordering is what moves focus.
    const slot = (index, localStart, localEnd) => ({
      index,
      localStart,
      localEnd,
      startDayOffset: 0,
      endDayOffset: 0,
    });
    const times = [
      ["09:00", "09:30"],
      ["09:30", "10:00"],
      ["10:00", "10:30"],
    ];
    const slotGroups = ["Mon", "Tue", "Wed"].map((label, column) => ({
      key: `weekday:${column + 1}`,
      label,
      weekday: column + 1,
      slots: times.map(([start, end], row) =>
        slot(column * 3 + row, start, end),
      ),
    }));
    render(
      <ScheduleGrid
        schedule={Array(9).fill(0)}
        slotGroups={slotGroups}
        readOnly={false}
        onCellPaint={jest.fn()}
      />,
    );
    const cell = (index) =>
      document.querySelector(`[data-cell-idx='${index}']`);

    // Down from the top row: two cells below, the nearer one wins.
    cell(0).focus();
    fireEvent.keyDown(cell(0), { key: "ArrowDown" });
    expect(cell(1)).toHaveFocus();
    // Up from the bottom row: two cells above.
    cell(2).focus();
    fireEvent.keyDown(cell(2), { key: "ArrowUp" });
    expect(cell(1)).toHaveFocus();
    // Left from the last column: two columns to the left.
    cell(7).focus();
    fireEvent.keyDown(cell(7), { key: "ArrowLeft" });
    expect(cell(4)).toHaveFocus();
    // Right from the first column: two columns to the right.
    cell(1).focus();
    fireEvent.keyDown(cell(1), { key: "ArrowRight" });
    expect(cell(4)).toHaveFocus();
  });
});
