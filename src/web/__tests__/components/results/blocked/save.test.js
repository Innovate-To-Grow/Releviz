/**
 * @jest-environment jsdom
 */

import "@/__tests__/components/results/support/api-mocks";

import "@testing-library/jest-dom";

import { resultsAreCurrent } from "@/__tests__/components/results/support/freshness";
import { act, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { updateEvent } from "@/lib/api/events";
import { resetPanel } from "@/__tests__/components/results/support/panel";
import {
  renderTimeTable,
  renderStatefulTimeTable,
} from "@/__tests__/components/results/fixtures/time-table";
import {
  weeklyEvent,
  blockedWeeklyEvent,
} from "@/__tests__/components/results/fixtures/weekly";
import {
  blockedTimesDetails,
  blockedTimesSummary,
  openBlockedTimes,
  paintCell,
  editorCell,
  saveButton,
  calendarGrid,
  paintBar,
  blockedStatus,
} from "@/__tests__/components/results/fixtures/blocked-times";

beforeEach(resetPanel);

test("the blocked-times step counts blocked rows defensively and keeps the disclosure controlled", async () => {
  const { unmount } = renderTimeTable({
    ...weeklyEvent,
    blockedSlots: "not-a-map",
  });
  await resultsAreCurrent();
  expect(blockedTimesDetails()).toHaveTextContent("0 slots blocked");
  expect(blockedTimesDetails()).not.toHaveAttribute("open");

  // Toggling the summary updates the controlled state.
  await userEvent.click(blockedTimesSummary());
  expect(blockedTimesDetails()).toHaveAttribute("open");
  await userEvent.click(blockedTimesSummary());
  expect(blockedTimesDetails()).not.toHaveAttribute("open");
  unmount();

  renderTimeTable({
    ...weeklyEvent,
    blockedSlots: { "weekday:1": "rows?", "weekday:3": [0, 3] },
  });
  await resultsAreCurrent();
  expect(blockedTimesDetails()).toHaveTextContent("2 slots blocked");
  expect(blockedTimesDetails()).not.toHaveAttribute("open");
});

test("painting on the calendar saves the marked rows and re-hydrates from the saved event", async () => {
  const onEventSaved = jest.fn();
  const savedEvent = blockedWeeklyEvent(
    { "weekday:1": [0] },
    { version: weeklyEvent.version + 1 },
  );
  let resolveSave;
  updateEvent.mockReturnValue(
    new Promise((resolve) => {
      resolveSave = resolve;
    }),
  );
  // `weeklyEvent` omits `slotCount`: the marks fall back to the highest
  // slot index.
  renderStatefulTimeTable(weeklyEvent, onEventSaved);
  await resultsAreCurrent();
  await openBlockedTimes();

  paintCell(0);
  expect(editorCell(0)).toHaveAttribute("data-blocked-paint", "true");
  expect(editorCell(0)).toHaveAttribute("aria-selected", "true");
  expect(screen.getByText("1 slots marked")).toBeInTheDocument();
  expect(saveButton()).toBeEnabled();
  expect(blockedTimesSummary()).toHaveTextContent("unsaved changes");

  await userEvent.click(saveButton());

  const savingButton = await screen.findByRole("button", { name: "Saving…" });
  expect(savingButton).toBeDisabled();
  expect(savingButton).toHaveAttribute("aria-busy", "true");
  // Saving freezes the paint surface without dropping its tab stop.
  expect(calendarGrid()).toHaveAttribute("aria-readonly", "true");
  expect(editorCell(0)).toHaveAttribute("aria-readonly", "true");
  expect(editorCell(0)).toHaveAttribute("tabindex", "0");
  expect(screen.getByRole("button", { name: "Clear all" })).toBeDisabled();
  expect(updateEvent).toHaveBeenCalledWith(
    "SCALE1",
    { blockedSlots: { "weekday:1": [0] }, expectedVersion: 4 },
    "token",
  );

  await act(async () => {
    resolveSave({ event: savedEvent, responsesReset: 0 });
  });

  expect(onEventSaved).toHaveBeenCalledWith({
    event: savedEvent,
    responsesReset: 0,
  });
  expect(await within(paintBar()).findByRole("status")).toHaveTextContent(
    "Blocked times saved.",
  );
  // The stored event now carries the block, so there is nothing to save,
  // and the step stays open with the calendar still painting.
  expect(editorCell(0)).toHaveAttribute("data-blocked-paint", "true");
  expect(saveButton()).toBeDisabled();
  expect(calendarGrid()).not.toHaveAttribute("aria-readonly");
  expect(blockedTimesDetails()).toHaveTextContent("1 slots blocked");
  expect(blockedTimesSummary()).not.toHaveTextContent("unsaved changes");
  expect(blockedTimesDetails()).toHaveAttribute("open");
  // Painting never picked a window.
  expect(document.getElementById("organizer-finalize")).not.toHaveAttribute(
    "open",
  );

  // Painting again clears the status.
  paintCell(3);
  expect(blockedStatus()).toBeNull();
  expect(screen.getByText("2 slots marked")).toBeInTheDocument();
  expect(saveButton()).toBeEnabled();
});
