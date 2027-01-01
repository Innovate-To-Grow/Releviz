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

  test("ScheduleGrid handles empty, invalid, sparse, overnight, and offset slot groups", () => {
    const painted = jest.fn();
    const first = render(<ScheduleGrid readOnly />);
    expect(
      screen.getByText("No schedule slots are configured."),
    ).toBeInTheDocument();
    first.unmount();

    const invalid = render(
      <ScheduleGrid schedule={[]} slotGroups={{ invalid: true }} readOnly />,
    );
    expect(
      screen.getByText("No schedule slots are configured."),
    ).toBeInTheDocument();
    invalid.unmount();

    render(
      <ScheduleGrid
        schedule={[0.25, 0, 1]}
        slotGroups={[
          {
            key: "sparse",
            label: "Sparse",
            slots: [
              null,
              {
                index: 0,
                localStart: "23:30",
                localEnd: "00:00",
                startDayOffset: 0,
                endDayOffset: 1,
                startOffset: "+00:00",
                endOffset: "+00:00",
              },
              null,
            ],
          },
          {
            key: "short",
            label: "Short",
            slots: [
              {
                index: 1,
                localStart: "23:00",
                localEnd: "23:30",
                startDayOffset: 0,
                endDayOffset: 0,
              },
              {
                index: 2,
                localStart: "23:30",
                localEnd: "00:00",
                startDayOffset: 1,
                endDayOffset: 1,
              },
            ],
          },
          { key: "none", label: "None" },
        ]}
        readOnly={false}
        showValues={false}
        onCellPaint={painted}
      />,
    );
    const overnightCell = document.querySelector("[data-cell-idx='0']");
    expect(overnightCell).toHaveAttribute(
      "title",
      expect.stringContaining("+1d"),
    );
    fireEvent.keyDown(overnightCell, { key: " " });
    fireEvent.keyDown(overnightCell, { key: "Escape" });
    expect(painted).toHaveBeenCalledWith(
      0,
      expect.objectContaining({ type: "keydown" }),
    );
  });
});
