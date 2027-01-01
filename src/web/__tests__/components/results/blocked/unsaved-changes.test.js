/**
 * @jest-environment jsdom
 */

import "@/__tests__/components/results/support/api-mocks";

import "@testing-library/jest-dom";

import { resultsAreCurrent } from "@/__tests__/components/results/support/freshness";
import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ResultsSnapshotPanel } from "@/components/schedule/OrganizerScalePanels";
import { updateEvent } from "@/lib/api/events";
import { reloadPage } from "@/lib/shared/navigation";
import { resetPanel } from "@/__tests__/components/results/support/panel";
import {
  blockedWeeklyEvent,
  weeklyEvent,
} from "@/__tests__/components/results/fixtures/weekly";
import {
  renderTimeTable,
  timeTableProps,
} from "@/__tests__/components/results/fixtures/time-table";
import {
  openBlockedTimes,
  paintCell,
  editorCell,
  blockedStatus,
  DISCARDED_MESSAGE,
  blockedAlert,
  saveButton,
  paintBar,
} from "@/__tests__/components/results/fixtures/blocked-times";

beforeEach(resetPanel);

test("the blocked-times draft announces unsaved marks it discards for a changed event", async () => {
  const stored = blockedWeeklyEvent({ "weekday:1": [1] });
  // The same days renamed Tue/Thu: the slot count is unchanged, so rows
  // would silently move onto other days.
  const renamedDays = {
    ...blockedWeeklyEvent({}, { version: 10 }),
    slotGroups: weeklyEvent.slotGroups.map((group, groupIndex) => ({
      ...group,
      key: `weekday:${[2, 4][groupIndex]}`,
      label: ["Tue", "Thu"][groupIndex],
      weekday: [2, 4][groupIndex],
    })),
  };
  const { rerender } = renderTimeTable(stored);
  await resultsAreCurrent();
  await openBlockedTimes();
  const show = (event) =>
    rerender(<ResultsSnapshotPanel {...timeTableProps(event)} />);

  paintCell(0);
  expect(screen.getByText("2 slots marked")).toBeInTheDocument();

  // A workspace refresh that returns the same schedule and blocks (a fresh
  // object with a newer version) leaves the paint alone.
  show({
    ...stored,
    version: stored.version + 1,
    slotGroups: stored.slotGroups.map((group) => ({ ...group })),
  });
  expect(editorCell(0)).toHaveAttribute("data-blocked-paint", "true");
  expect(screen.getByText("2 slots marked")).toBeInTheDocument();
  expect(blockedStatus()).toBeNull();

  // Another session changed the blocks: they replace the paint, with a note.
  show(blockedWeeklyEvent({ "weekday:3": [2] }, { version: 9 }));
  expect(editorCell(0)).toHaveAttribute("data-blocked-paint", "false");
  expect(editorCell(1)).toHaveAttribute("data-blocked-paint", "false");
  expect(editorCell(6)).toHaveAttribute("data-blocked-paint", "true");
  expect(blockedStatus()).toHaveTextContent(DISCARDED_MESSAGE);
  expect(blockedStatus()).toHaveClass("blocked-slots-controls__note--warning");
  expect(blockedAlert()).toBeNull();
  expect(screen.getByText("1 slots marked")).toBeInTheDocument();
  expect(saveButton()).toBeDisabled();

  // Painting again clears the note.
  paintCell(3);
  expect(blockedStatus()).toBeNull();
  expect(screen.getByText("2 slots marked")).toBeInTheDocument();

  // A schedule edit that changes the index space resets the marks too.
  show(renamedDays);
  expect(editorCell(3)).toHaveAttribute("data-blocked-paint", "false");
  expect(editorCell(6)).toHaveAttribute("data-blocked-paint", "false");
  expect(blockedStatus()).toHaveTextContent(DISCARDED_MESSAGE);
  expect(screen.getByText("0 slots marked")).toBeInTheDocument();

  // With nothing unsaved, a change of blocks re-hydrates quietly.
  show({
    ...renamedDays,
    version: 11,
    blockedSlots: { "weekday:2": [0] },
    slotGroups: renamedDays.slotGroups.map((group) => ({
      ...group,
      slots: group.slots.map((slot) => ({
        ...slot,
        blocked: group.key === "weekday:2" && slot.index === 0,
      })),
    })),
  });
  expect(editorCell(0)).toHaveAttribute("data-blocked-paint", "true");
  expect(screen.getByText("1 slots marked")).toBeInTheDocument();
  expect(blockedStatus()).toBeNull();
  expect(saveButton()).toBeDisabled();
});

test("the blocked-times draft reloads the page for a conflict without the newer event", async () => {
  const onEventSaved = jest.fn();
  updateEvent.mockRejectedValueOnce(
    Object.assign(new Error("Version mismatch"), { status: 409 }),
  );
  renderTimeTable(weeklyEvent, { onEventSaved });
  await resultsAreCurrent();
  await openBlockedTimes();

  paintCell(2);
  await userEvent.click(saveButton());

  const alert = await within(paintBar()).findByRole("alert");
  await userEvent.click(
    within(alert).getByRole("button", { name: "Reload latest event" }),
  );
  expect(reloadPage).toHaveBeenCalledTimes(1);
  expect(onEventSaved).not.toHaveBeenCalled();
  // Whatever was painted stays until the page reloads.
  expect(editorCell(2)).toHaveAttribute("data-blocked-paint", "true");
});
