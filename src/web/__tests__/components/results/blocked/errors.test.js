/**
 * @jest-environment jsdom
 */

import "@/__tests__/components/results/support/api-mocks";

import "@testing-library/jest-dom";

import { resultsAreCurrent } from "@/__tests__/components/results/support/freshness";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { updateEvent } from "@/lib/api/events";
import {
  resetPanel,
  baseEvent,
} from "@/__tests__/components/results/support/panel";
import {
  weeklyEvent,
  blockedWeeklyEvent,
} from "@/__tests__/components/results/fixtures/weekly";
import { renderTimeTable } from "@/__tests__/components/results/fixtures/time-table";
import {
  openBlockedTimes,
  paintCell,
  saveButton,
  paintBar,
  blockedAlert,
  calendarGrid,
  editorCell,
} from "@/__tests__/components/results/fixtures/blocked-times";

beforeEach(resetPanel);

test("the blocked-times draft surfaces other failures without a reload action", async () => {
  updateEvent
    .mockRejectedValueOnce(
      Object.assign(new Error("Blocked slots leave no open window."), {
        status: 400,
      }),
    )
    .mockRejectedValueOnce(
      Object.assign(new Error("Responses would be reset."), {
        status: 409,
        requiresResponseReset: true,
        event: weeklyEvent,
      }),
    )
    .mockRejectedValueOnce(Object.assign(new Error(""), { status: 500 }));
  renderTimeTable(weeklyEvent);
  await resultsAreCurrent();
  await openBlockedTimes();

  paintCell(4);
  await userEvent.click(saveButton());
  let alert = await within(paintBar()).findByRole("alert");
  expect(alert).toHaveTextContent("Blocked slots leave no open window.");
  expect(
    within(alert).queryByRole("button", { name: "Reload latest event" }),
  ).not.toBeInTheDocument();
  // Painting again clears the failure.
  paintCell(5);
  expect(blockedAlert()).toBeNull();

  // A 409 demanding a reset cannot come from blocks; it is shown as is.
  await userEvent.click(saveButton());
  alert = await within(paintBar()).findByRole("alert");
  expect(alert).toHaveTextContent("Responses would be reset.");
  expect(
    within(alert).queryByRole("button", { name: "Reload latest event" }),
  ).not.toBeInTheDocument();

  // Clearing every mark also clears the failure; with no stored blocks there
  // is nothing to save until a mark returns.
  await userEvent.click(screen.getByRole("button", { name: "Clear all" }));
  expect(blockedAlert()).toBeNull();
  expect(saveButton()).toBeDisabled();
  paintCell(6);
  await userEvent.click(saveButton());
  expect(await within(paintBar()).findByRole("alert")).toHaveTextContent(
    "Failed to save blocked times.",
  );
});

test.each([
  [
    "a finalized event",
    { status: "finalized" },
    "Reactivate this finalized event before editing it.",
  ],
  [
    "an event with a confirmed meeting",
    { finalMeeting: { id: "final-1" } },
    "Reactivate the event before editing a confirmed meeting.",
  ],
])(
  "the blocked-times paint surface is read-only for %s",
  async (_label, overrides, reason) => {
    renderTimeTable(blockedWeeklyEvent({ "weekday:1": [1] }, overrides));
    await resultsAreCurrent();
    await openBlockedTimes();

    expect(saveButton()).toBeDisabled();
    expect(saveButton()).toHaveAttribute("title", reason);
    const clearAll = screen.getByRole("button", { name: "Clear all" });
    expect(clearAll).toBeDisabled();
    expect(clearAll).toHaveAttribute("title", reason);
    expect(screen.getByRole("button", { name: "Blocked" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Open" })).toBeDisabled();
    // The reason is visible, not just a tooltip, and the calendar says so.
    expect(within(paintBar()).getByText(reason)).toBeInTheDocument();
    expect(screen.getByText("Blocked times (read-only)")).toBeInTheDocument();
    expect(screen.queryByText("Marking blocked times")).not.toBeInTheDocument();
    // Read-only, yet still reachable: the grid keeps its tab stop.
    expect(calendarGrid()).toHaveAttribute("aria-readonly", "true");
    expect(editorCell(0)).toHaveAttribute("aria-readonly", "true");
    expect(editorCell(0)).toHaveAttribute("tabindex", "0");
    paintCell(0);
    fireEvent.keyDown(editorCell(0), { key: "Enter" });
    expect(editorCell(0)).toHaveAttribute("data-blocked-paint", "false");
    expect(screen.getByText("1 slots marked")).toBeInTheDocument();
  },
);

test("the blocked-times draft handles events without slot groups or slots", async () => {
  updateEvent.mockResolvedValue({ event: weeklyEvent });
  const { unmount } = renderTimeTable(baseEvent);
  await resultsAreCurrent();
  // No slots: the calendar shows its empty state (the only one on screen)
  // and the step has nothing to paint on.
  expect(
    screen.getByRole("heading", { name: "No schedule slots are configured." }),
  ).toBeInTheDocument();
  expect(screen.queryByRole("grid")).not.toBeInTheDocument();
  await openBlockedTimes();
  expect(screen.getByText("0 slots marked")).toBeInTheDocument();
  expect(saveButton()).toBeDisabled();
  unmount();

  // A group without slots contributes nothing to the marks or the calendar.
  renderTimeTable({
    ...weeklyEvent,
    slotGroups: [
      { key: "weekday:1", label: "Mon" },
      ...weeklyEvent.slotGroups.slice(1),
    ],
  });
  await resultsAreCurrent();
  await openBlockedTimes();
  expect(calendarGrid().querySelectorAll("[data-cell-idx]")).toHaveLength(4);
  expect(screen.getByText("0 slots marked")).toBeInTheDocument();

  // ...and is skipped when serializing the marked rows.
  paintCell(4);
  await userEvent.click(saveButton());
  await waitFor(() =>
    expect(updateEvent).toHaveBeenCalledWith(
      "SCALE1",
      { blockedSlots: { "weekday:3": [0] }, expectedVersion: 4 },
      "token",
    ),
  );
});
