/**
 * @jest-environment jsdom
 */

import "@/__tests__/components/site/support/page-mocks";

import "@testing-library/jest-dom";

import { fireEvent, render } from "@testing-library/react";
import ScheduleGrid from "@/components/availability/ScheduleGrid";
import { resetInterface } from "@/__tests__/components/site/support/interface";
import { blockedSlotGroups } from "@/__tests__/components/site/support/blocked-slots";

describe("small UI modules", () => {
  beforeEach(resetInterface);

  test("ScheduleGrid renders organizer-blocked slots as inert cells that strokes and keys skip", () => {
    const painted = jest.fn();
    document.elementFromPoint = jest.fn();
    render(
      <ScheduleGrid
        schedule={[1, 0, 1, 0, 0.5, 0]}
        slotGroups={blockedSlotGroups()}
        readOnly={false}
        onCellPaint={painted}
        participantDetails={[{ name: "Ada", schedule: [1, 0, 1, 0, 0.5, 0] }]}
      />,
    );
    const cell = (index) =>
      document.querySelector(`[data-cell-idx='${index}']`);

    for (const [index, label] of [
      [0, "Mon, 9:00 AM – 9:30 AM, blocked for this event"],
      [4, "Tue, 9:30 AM – 10:00 AM, blocked for this event"],
    ]) {
      expect(cell(index)).toHaveClass(
        "schedule-grid-cell",
        "schedule-grid-cell-blocked",
      );
      expect(cell(index)).toHaveAttribute("role", "gridcell");
      expect(cell(index)).toHaveAttribute("aria-disabled", "true");
      expect(cell(index)).toHaveAttribute("data-blocked", "true");
      expect(cell(index)).toHaveAttribute("aria-label", label);
      expect(cell(index)).toHaveAttribute("title", label);
      expect(cell(index)).not.toHaveAttribute("tabindex");
      expect(cell(index)).not.toHaveAttribute("data-availability");
      expect(cell(index)).not.toHaveAttribute("aria-selected");
      expect(cell(index).style.backgroundColor).toBe("");
      expect(cell(index)).toBeEmptyDOMElement();
    }
    expect(cell(0)).toHaveAttribute("data-first-row", "true");
    expect(cell(0)).toHaveAttribute("data-first-column", "true");
    expect(cell(4)).not.toHaveAttribute("data-first-row");
    expect(cell(4)).not.toHaveAttribute("data-first-column");
    // Open cells keep their stored availability and glyph.
    expect(cell(2)).toHaveAttribute("data-availability", "free");
    expect(cell(2)).toHaveTextContent("✓");
    expect(cell(2)).toHaveAttribute("title", expect.stringContaining("Ada"));

    // The roving tab stop skips the blocked first cell.
    const tabbable = document.querySelectorAll(
      "[role='gridcell'][tabindex='0']",
    );
    expect(tabbable).toHaveLength(1);
    expect(tabbable[0]).toBe(cell(1));

    // Blocked cells have no pointer or keyboard handlers at all.
    fireEvent.pointerDown(cell(0), {
      button: 0,
      pointerId: 1,
      pointerType: "mouse",
    });
    fireEvent.keyDown(cell(0), { key: "Enter" });
    fireEvent.keyDown(cell(4), { key: " " });
    expect(painted).not.toHaveBeenCalled();

    // A stroke crossing a blocked cell never paints it.
    fireEvent.pointerDown(cell(3), {
      button: 0,
      pointerId: 2,
      pointerType: "mouse",
    });
    expect(painted).toHaveBeenCalledTimes(1);
    expect(painted).toHaveBeenLastCalledWith(
      3,
      expect.objectContaining({ phase: "start" }),
    );
    document.elementFromPoint.mockReturnValue(cell(4));
    fireEvent.pointerMove(cell(3), {
      clientX: 1,
      clientY: 1,
      pointerId: 2,
      pointerType: "mouse",
    });
    expect(painted).toHaveBeenCalledTimes(1);
    // Even a target that reports a blocked index without the marker attribute
    // (an inner node of a blocked cell, say) is ignored by paintCell.
    document.elementFromPoint.mockReturnValue({
      closest: () => ({ dataset: { cellIdx: "0" } }),
    });
    fireEvent.pointerMove(cell(3), {
      clientX: 2,
      clientY: 2,
      pointerId: 2,
      pointerType: "mouse",
    });
    expect(painted).toHaveBeenCalledTimes(1);
    document.elementFromPoint.mockReturnValue(cell(5));
    fireEvent.pointerMove(cell(3), {
      clientX: 3,
      clientY: 3,
      pointerId: 2,
      pointerType: "mouse",
    });
    expect(painted).toHaveBeenCalledTimes(2);
    expect(painted).toHaveBeenLastCalledWith(
      5,
      expect.objectContaining({ phase: "move" }),
    );
    fireEvent.pointerUp(cell(3), { pointerId: 2, pointerType: "mouse" });

    // Arrow keys step over blocked cells and stop when only blocked cells
    // remain in that direction.
    cell(3).focus();
    fireEvent.keyDown(cell(3), { key: "ArrowDown" });
    expect(cell(5)).toHaveFocus();
    fireEvent.keyDown(cell(5), { key: "ArrowUp" });
    expect(cell(3)).toHaveFocus();
    fireEvent.keyDown(cell(3), { key: "ArrowLeft" });
    expect(cell(3)).toHaveFocus();
    fireEvent.keyDown(cell(3), { key: "Home", ctrlKey: true });
    expect(cell(1)).toHaveFocus();
  });
});
