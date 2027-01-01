/**
 * @jest-environment jsdom
 */

import "@/__tests__/components/site/support/page-mocks";

import "@testing-library/jest-dom";

import { fireEvent, render, screen } from "@testing-library/react";
import ScheduleGrid from "@/components/availability/ScheduleGrid";
import { resetInterface } from "@/__tests__/components/site/support/interface";

describe("small UI modules", () => {
  beforeEach(resetInterface);

  test("ScheduleGrid paints stable pointer strokes and renders values/tooltips", () => {
    const painted = jest.fn();
    const schedule = Array(4).fill(0);
    schedule[1] = 1;
    const slotGroups = [
      {
        key: "weekday:1",
        label: "Mon",
        weekday: 1,
        slots: [
          {
            index: 0,
            localStart: "09:00",
            localEnd: "09:30",
            startDayOffset: 0,
            endDayOffset: 0,
          },
          {
            index: 1,
            localStart: "09:30",
            localEnd: "10:00",
            startDayOffset: 0,
            endDayOffset: 0,
          },
        ],
      },
      {
        key: "weekday:2",
        label: "Tue",
        weekday: 2,
        slots: [
          {
            index: 2,
            localStart: "09:00",
            localEnd: "09:30",
            startDayOffset: 0,
            endDayOffset: 0,
          },
          {
            index: 3,
            localStart: "09:30",
            localEnd: "10:00",
            startDayOffset: 0,
            endDayOffset: 0,
          },
        ],
      },
    ];
    document.elementFromPoint = jest.fn();
    render(
      <ScheduleGrid
        schedule={schedule}
        slotGroups={slotGroups}
        readOnly={false}
        showValues
        onCellPaint={painted}
        label="Availability"
        participantDetails={[{ name: "Ada", schedule }]}
      />,
    );
    const cell = document.querySelector("[data-cell-idx='1']");
    const otherCell = document.querySelector("[data-cell-idx='2']");
    document.elementFromPoint.mockReturnValue(cell);
    fireEvent.pointerDown(cell, {
      button: 0,
      pointerId: 7,
      pointerType: "pen",
    });
    expect(painted).toHaveBeenCalledWith(
      1,
      expect.objectContaining({ phase: "start" }),
    );
    fireEvent.pointerMove(cell, {
      clientX: 1,
      clientY: 1,
      pointerId: 7,
      pointerType: "pen",
    });
    expect(painted).toHaveBeenCalledTimes(1);
    document.elementFromPoint.mockReturnValue(otherCell);
    fireEvent.pointerMove(cell, {
      clientX: 2,
      clientY: 2,
      pointerId: 7,
      pointerType: "pen",
    });
    expect(painted).toHaveBeenLastCalledWith(
      2,
      expect.objectContaining({ phase: "move" }),
    );
    fireEvent.pointerCancel(cell, { pointerId: 7, pointerType: "pen" });
    fireEvent.pointerMove(cell, {
      clientX: 1,
      clientY: 1,
      pointerId: 7,
      pointerType: "pen",
    });
    expect(painted).toHaveBeenCalledTimes(2);
    expect(screen.getByText("Availability")).toBeInTheDocument();
    expect(document.querySelector("[data-cell-idx='1']")).toHaveAttribute(
      "title",
      expect.stringContaining("Ada: 1.00"),
    );
    fireEvent.keyDown(cell, { key: "Enter" });
    expect(painted).toHaveBeenCalledWith(
      1,
      expect.objectContaining({ phase: "keyboard", type: "keydown" }),
    );

    const tabbableCells = document.querySelectorAll(
      "[role='gridcell'][tabindex='0']",
    );
    expect(tabbableCells).toHaveLength(1);
    const firstCell = document.querySelector("[data-cell-idx='0']");
    firstCell.focus();
    fireEvent.keyDown(firstCell, { key: "ArrowRight" });
    expect(document.querySelector("[data-cell-idx='2']")).toHaveFocus();
    fireEvent.keyDown(document.activeElement, { key: "ArrowDown" });
    expect(document.querySelector("[data-cell-idx='3']")).toHaveFocus();
    expect(document.querySelector("[data-cell-idx='3']")).toHaveAttribute(
      "tabindex",
      "0",
    );
  });
});
