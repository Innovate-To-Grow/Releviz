/**
 * @jest-environment jsdom
 */

import "@testing-library/jest-dom";

import { useState } from "react";
import { fireEvent, render } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import MeetingCalendar from "@/components/schedule/MeetingCalendar";
import {
  resetCalendar,
  cell,
  tabbableCells,
} from "@/__tests__/components/calendar/support/calendar";
import {
  resetPaintSurface,
  restorePaintSurface,
  renderPainting,
  down,
  setPointerCapture,
  move,
  gridElement,
  marks,
} from "@/__tests__/components/calendar/support/paint-surface";
import {
  weeklyEvent,
  results,
  NOW,
} from "@/__tests__/components/calendar/support/calendar-events";

describe("MeetingCalendar", () => {
  beforeEach(resetCalendar);

  describe("blocked-times painting", () => {
    beforeEach(resetPaintSurface);

    afterEach(restorePaintSurface);

    test("a pointer stroke paints each cell once and follows the pointer", async () => {
      const { onPaint, onSelect } = renderPainting();

      down(cell(0));
      expect(onPaint).toHaveBeenCalledTimes(1);
      expect(onPaint).toHaveBeenLastCalledWith(0);
      expect(setPointerCapture).toHaveBeenCalledWith(1);
      // Tab returns to the last painted cell.
      expect(tabbableCells().map((c) => c.dataset.cellIdx)).toEqual(["0"]);

      // The stroke follows the pointer through hit-testing...
      document.elementFromPoint.mockReturnValue(cell(2));
      move(gridElement());
      expect(onPaint).toHaveBeenLastCalledWith(2);
      expect(onPaint).toHaveBeenCalledTimes(2);
      // ...paints a cell once per stroke...
      move(gridElement());
      expect(onPaint).toHaveBeenCalledTimes(2);
      // ...ignores empty space and cells outside this calendar...
      document.elementFromPoint.mockReturnValue(null);
      move(gridElement());
      const foreign = document.createElement("div");
      foreign.dataset.cellIdx = "3";
      document.elementFromPoint.mockReturnValue(foreign);
      move(gridElement());
      expect(onPaint).toHaveBeenCalledTimes(2);
      // ...and another pointer.
      document.elementFromPoint.mockReturnValue(cell(3));
      move(gridElement(), { pointerId: 9 });
      expect(onPaint).toHaveBeenCalledTimes(2);

      // Releasing ends the stroke: moving paints nothing more.
      fireEvent.pointerUp(gridElement(), { pointerId: 1 });
      move(gridElement());
      expect(onPaint).toHaveBeenCalledTimes(2);

      // A click is a stroke of one cell, never a pick.
      await userEvent.click(cell(1));
      expect(onPaint).toHaveBeenLastCalledWith(1);
      expect(onPaint).toHaveBeenCalledTimes(3);
      expect(onSelect).not.toHaveBeenCalled();
    });

    test("a stroke survives the re-render that its own paint causes", () => {
      // The real draft hands the calendar a new marks array on every paint;
      // the stroke must carry on across that re-render.
      const painted = jest.fn();
      function Harness() {
        const [draftMarks, setDraftMarks] = useState(marks);
        const onPaint = (index) => {
          painted(index);
          setDraftMarks((current) =>
            current.map((value, at) => (at === index ? 1 : value)),
          );
        };
        return (
          <MeetingCalendar
            event={weeklyEvent}
            results={results}
            channel="inperson"
            onSelect={jest.fn()}
            onChannelChange={jest.fn()}
            now={NOW}
            blockedEditing={{ marks: draftMarks, onPaint, readOnly: false }}
          />
        );
      }
      render(<Harness />);

      down(cell(1));
      expect(cell(1)).toHaveAttribute("data-blocked-paint", "true");
      document.elementFromPoint.mockReturnValue(cell(2));
      move(gridElement());
      expect(painted).toHaveBeenNthCalledWith(1, 1);
      expect(painted).toHaveBeenNthCalledWith(2, 2);
      expect(cell(2)).toHaveAttribute("data-blocked-paint", "true");
      document.elementFromPoint.mockReturnValue(cell(3));
      move(gridElement());
      expect(cell(3)).toHaveAttribute("data-blocked-paint", "true");
      expect(painted).toHaveBeenCalledTimes(3);
    });

    test("a stroke ends on cancel, lost capture and window blur", () => {
      const { onPaint } = renderPainting();
      const resume = () => {
        document.elementFromPoint.mockReturnValue(cell(2));
        move(gridElement());
      };

      down(cell(0));
      fireEvent.pointerCancel(gridElement(), { pointerId: 1 });
      resume();
      expect(onPaint).toHaveBeenCalledTimes(1);

      down(cell(0));
      fireEvent.lostPointerCapture(gridElement(), { pointerId: 1 });
      resume();
      expect(onPaint).toHaveBeenCalledTimes(2);

      down(cell(0));
      fireEvent.blur(window);
      resume();
      expect(onPaint).toHaveBeenCalledTimes(3);
    });

    test("paints without pointer capture support", () => {
      delete Element.prototype.setPointerCapture;
      const { onPaint } = renderPainting();

      down(cell(3));
      expect(onPaint).toHaveBeenCalledWith(3);
    });
  });
});
