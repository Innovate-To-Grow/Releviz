/**
 * @jest-environment jsdom
 */

import "@testing-library/jest-dom";

import { act, fireEvent, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import {
  resetCalendar,
  renderCalendar,
  tabbableCells,
  cell,
  columnHeaders,
} from "@/__tests__/components/calendar/support/calendar";

describe("MeetingCalendar", () => {
  beforeEach(resetCalendar);

  test("supports roving focus and keyboard selection", () => {
    const { onSelect } = renderCalendar();

    // Nothing selected: the single tab stop is the top recommendation's first cell.
    expect(tabbableCells().map((c) => c.dataset.cellIdx)).toEqual(["1"]);

    act(() => cell(1).focus());
    expect(document.activeElement).toBe(cell(1));

    fireEvent.keyDown(cell(1), { key: "ArrowRight" });
    expect(document.activeElement).toBe(cell(5));
    expect(tabbableCells().map((c) => c.dataset.cellIdx)).toEqual(["5"]);

    fireEvent.keyDown(cell(5), { key: "ArrowDown" });
    expect(document.activeElement).toBe(cell(6));

    fireEvent.keyDown(cell(6), { key: "Home" });
    expect(document.activeElement).toBe(cell(2));

    fireEvent.keyDown(cell(2), { key: "End" });
    expect(document.activeElement).toBe(cell(6));

    fireEvent.keyDown(cell(6), { key: "ArrowLeft" });
    expect(document.activeElement).toBe(cell(2));

    fireEvent.keyDown(cell(2), { key: "ArrowUp" });
    expect(document.activeElement).toBe(cell(1));

    fireEvent.keyDown(cell(1), { key: "Home", ctrlKey: true });
    expect(document.activeElement).toBe(cell(0));

    fireEvent.keyDown(cell(0), { key: "End", ctrlKey: true });
    expect(document.activeElement).toBe(cell(7));

    fireEvent.keyDown(cell(7), { key: "Home", ctrlKey: true });
    expect(document.activeElement).toBe(cell(0));
    expect(tabbableCells()).toHaveLength(1);

    fireEvent.keyDown(cell(0), { key: "Enter" });
    expect(onSelect).toHaveBeenCalledTimes(1);
    expect(onSelect).toHaveBeenLastCalledWith(
      expect.objectContaining({
        slotIndices: [0, 1],
        startsAt: "2026-09-14T09:00:00.000Z",
      }),
    );

    fireEvent.keyDown(cell(2), { key: " " });
    expect(onSelect).toHaveBeenCalledTimes(2);
    expect(onSelect).toHaveBeenLastCalledWith(
      expect.objectContaining({
        slotIndices: [2, 3],
        startsAt: "2026-09-14T10:00:00.000Z",
        endsAt: "2026-09-14T11:00:00.000Z",
      }),
    );

    fireEvent.keyDown(cell(0), { key: "PageDown" });
    expect(columnHeaders()).toEqual(["Mon, Sep 21", "Wed, Sep 23"]);

    fireEvent.keyDown(cell(0), { key: "PageUp" });
    expect(columnHeaders()).toEqual(["Mon, Sep 14", "Wed, Sep 16"]);
  });

  test("navigates between weeks and back to the current week", async () => {
    renderCalendar();

    const range = screen.getByRole("group", { name: "Calendar range" });
    await userEvent.click(
      within(range).getByRole("button", { name: "Next week" }),
    );
    expect(columnHeaders()).toEqual(["Mon, Sep 21", "Wed, Sep 23"]);
    expect(screen.getByRole("grid")).toHaveAccessibleName(
      "Meeting time calendar, Sep 20 – 26, 2026",
    );

    await userEvent.click(
      within(range).getByRole("button", { name: "Previous week" }),
    );
    await userEvent.click(
      within(range).getByRole("button", { name: "Previous week" }),
    );
    expect(columnHeaders()).toEqual(["Mon, Sep 7", "Wed, Sep 9"]);

    await userEvent.click(
      within(range).getByRole("button", { name: "Next week" }),
    );
    expect(columnHeaders()).toEqual(["Mon, Sep 14", "Wed, Sep 16"]);

    await userEvent.click(
      within(range).getByRole("button", { name: "This week" }),
    );
    expect(columnHeaders()).toEqual(["Mon, Sep 7", "Wed, Sep 9"]);
    expect(screen.getByRole("grid")).toHaveAccessibleName(
      "Meeting time calendar, Sep 6 – 12, 2026",
    );
    expect(
      within(range).getByRole("button", { name: "Previous week" }),
    ).toBeEnabled();
    expect(
      within(range).getByRole("button", { name: "Next week" }),
    ).toBeEnabled();
  });
});
