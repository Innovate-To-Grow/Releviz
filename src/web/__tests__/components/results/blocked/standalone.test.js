/**
 * @jest-environment jsdom
 */

import "@/__tests__/components/results/support/api-mocks";

import "@testing-library/jest-dom";

import { resultsAreCurrent } from "@/__tests__/components/results/support/freshness";
import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useBlockedSlotsDraft } from "@/components/availability/BlockedSlotsEditor";
import { updateEvent } from "@/lib/api/events";
import {
  resetPanel,
  getToken,
} from "@/__tests__/components/results/support/panel";
import { weeklyEvent } from "@/__tests__/components/results/fixtures/weekly";
import { renderTimeTable } from "@/__tests__/components/results/fixtures/time-table";
import {
  openBlockedTimes,
  saveButton,
  calendarGrid,
  paintCell,
  editorCell,
  paintBar,
} from "@/__tests__/components/results/fixtures/blocked-times";

beforeEach(resetPanel);

test("the blocked-times draft stands alone without a lock or a save listener", async () => {
  updateEvent.mockResolvedValue({ event: weeklyEvent });
  renderTimeTable(weeklyEvent);
  await resultsAreCurrent();
  await openBlockedTimes();

  // Unlocked by default: no lock title, and the grid takes paint.
  expect(saveButton()).not.toHaveAttribute("title");
  expect(screen.getByRole("button", { name: "Clear all" })).not.toHaveAttribute(
    "title",
  );
  expect(calendarGrid()).not.toHaveAttribute("aria-readonly");
  paintCell(0);
  expect(editorCell(0)).toHaveAttribute("data-blocked-paint", "true");

  await userEvent.click(saveButton());
  await waitFor(() =>
    expect(updateEvent).toHaveBeenCalledWith(
      "SCALE1",
      { blockedSlots: { "weekday:1": [0] }, expectedVersion: 4 },
      "token",
    ),
  );
  expect(await within(paintBar()).findByRole("status")).toHaveTextContent(
    "Blocked times saved.",
  );
});

test("the blocked-times draft hook defaults to an unlocked, saveable draft", async () => {
  updateEvent.mockResolvedValue({ event: weeklyEvent });
  const seen = {};
  function Probe() {
    const draft = useBlockedSlotsDraft(weeklyEvent, { getToken });
    Object.assign(seen, draft);
    return (
      <button type="button" onClick={() => draft.paint(2)}>
        paint
      </button>
    );
  }
  render(<Probe />);
  expect(seen.locked).toBe(false);
  expect(seen.lockTitle).toBeUndefined();
  expect(seen.lockReason).toBe("");
  expect(seen.surface).toEqual({
    marks: [0, 0, 0, 0, 0, 0, 0, 0],
    onPaint: seen.paint,
    readOnly: false,
  });
  await userEvent.click(screen.getByRole("button", { name: "paint" }));
  expect(seen.marks[2]).toBe(1);
  expect(seen.dirty).toBe(true);
  // Saving without a listener still stores the marks.
  await act(async () => {
    await seen.save();
  });
  expect(updateEvent).toHaveBeenCalledWith(
    "SCALE1",
    { blockedSlots: { "weekday:1": [2] }, expectedVersion: 4 },
    "token",
  );
  expect(seen.status).toBe("Blocked times saved.");
});
