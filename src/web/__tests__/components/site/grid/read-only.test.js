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

  test("ScheduleGrid supports read-only specific dates", () => {
    const painted = jest.fn();
    render(
      <ScheduleGrid
        schedule={[0.5, 1]}
        slotGroups={[
          {
            key: "date:2026-07-08",
            label: "2026-07-08",
            slots: [
              {
                index: 0,
                localStart: "09:00",
                localEnd: "09:30",
                startDayOffset: 0,
                endDayOffset: 0,
                startOffset: "-07:00",
                endOffset: "-07:00",
              },
            ],
          },
          {
            key: "date:2026-07-09",
            label: "2026-07-09",
            slots: [
              {
                index: 1,
                localStart: "09:00",
                localEnd: "09:30",
                startDayOffset: 0,
                endDayOffset: 0,
                startOffset: "-07:00",
                endOffset: "-07:00",
              },
            ],
          },
        ]}
        readOnly
        showValues
        onCellPaint={painted}
      />,
    );
    fireEvent.pointerDown(document.querySelector("[data-cell-idx='0']"), {
      button: 0,
      pointerId: 1,
      pointerType: "mouse",
    });
    expect(painted).not.toHaveBeenCalled();
    expect(screen.getByText("2026-07-08")).toBeInTheDocument();
  });

  test("ScheduleGrid defaults to all days and handles pointer movement off cells", () => {
    const painted = jest.fn();
    document.elementFromPoint = jest.fn().mockReturnValue(null);
    render(
      <ScheduleGrid
        schedule={[0]}
        slotGroups={[
          {
            key: "weekday:0",
            label: "Sun",
            slots: [
              {
                index: 0,
                localStart: "09:00",
                localEnd: "09:30",
                startDayOffset: 0,
                endDayOffset: 0,
              },
            ],
          },
        ]}
        readOnly={false}
        showValues={false}
        onCellPaint={painted}
      />,
    );
    const emptyTargetCell = document.querySelector("[data-cell-idx='0']");
    fireEvent.pointerDown(emptyTargetCell, {
      button: 0,
      pointerId: 2,
      pointerType: "touch",
    });
    fireEvent.pointerMove(emptyTargetCell, {
      clientX: 1,
      clientY: 1,
      pointerId: 2,
      pointerType: "touch",
    });
    expect(painted).toHaveBeenCalledTimes(1);
    expect(screen.getByText("Sun")).toBeInTheDocument();
  });
});
