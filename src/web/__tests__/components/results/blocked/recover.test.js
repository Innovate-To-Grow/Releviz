/**
 * @jest-environment jsdom
 */

import "@/__tests__/components/results/support/api-mocks";

import "@testing-library/jest-dom";

import { resultsAreCurrent } from "@/__tests__/components/results/support/freshness";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { updateEvent } from "@/lib/api/events";
import { reloadPage } from "@/lib/shared/navigation";
import { resetPanel } from "@/__tests__/components/results/support/panel";
import {
  weeklyEvent,
  blockedWeeklyEvent,
} from "@/__tests__/components/results/fixtures/weekly";
import {
  renderTimeTable,
  renderStatefulTimeTable,
} from "@/__tests__/components/results/fixtures/time-table";
import {
  openBlockedTimes,
  saveButton,
  paintCell,
  editorCell,
  calendarGrid,
  paintBar,
  blockedAlert,
  blockedTimesDetails,
  blockedTimesSummary,
  DISCARDED_MESSAGE,
} from "@/__tests__/components/results/fixtures/blocked-times";

beforeEach(resetPanel);

test("the Open brush unmarks on the calendar and Clear all clears every mark", async () => {
  updateEvent.mockResolvedValue({ event: weeklyEvent });
  renderTimeTable(blockedWeeklyEvent({ "weekday:1": [1], "weekday:3": [2] }));
  await resultsAreCurrent();
  await openBlockedTimes();
  expect(saveButton()).toBeDisabled();

  await userEvent.click(screen.getByRole("button", { name: "Open" }));
  expect(screen.getByRole("button", { name: "Open" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  expect(screen.getByRole("button", { name: "Blocked" })).toHaveAttribute(
    "aria-pressed",
    "false",
  );
  paintCell(1);
  expect(editorCell(1)).toHaveAttribute("data-blocked-paint", "false");
  expect(screen.getByText("1 slots marked")).toBeInTheDocument();
  expect(saveButton()).toBeEnabled();
  // Painting an already open slot with the Open brush changes nothing.
  paintCell(1);
  expect(screen.getByText("1 slots marked")).toBeInTheDocument();

  // Restoring the stored block leaves nothing to save again.
  await userEvent.click(screen.getByRole("button", { name: "Blocked" }));
  paintCell(1);
  expect(editorCell(1)).toHaveAttribute("data-blocked-paint", "true");
  expect(saveButton()).toBeDisabled();

  await userEvent.click(screen.getByRole("button", { name: "Clear all" }));
  expect(screen.getByText("0 slots marked")).toBeInTheDocument();
  expect(
    calendarGrid().querySelectorAll('[data-blocked-paint="true"]'),
  ).toHaveLength(0);
  expect(saveButton()).toBeEnabled();

  await userEvent.click(saveButton());
  await waitFor(() =>
    expect(updateEvent).toHaveBeenCalledWith(
      "SCALE1",
      { blockedSlots: {}, expectedVersion: 4 },
      "token",
    ),
  );
  expect(await within(paintBar()).findByRole("status")).toHaveTextContent(
    "Blocked times saved.",
  );
});

test("the blocked-times draft recovers from a conflict by loading the newer event", async () => {
  const onEventSaved = jest.fn();
  const newerEvent = blockedWeeklyEvent(
    { "weekday:3": [3] },
    { version: weeklyEvent.version + 5 },
  );
  updateEvent.mockRejectedValueOnce(
    Object.assign(new Error("Version mismatch"), {
      status: 409,
      event: newerEvent,
    }),
  );
  renderStatefulTimeTable(weeklyEvent, onEventSaved);
  await resultsAreCurrent();
  await openBlockedTimes();

  paintCell(0);
  await userEvent.click(saveButton());

  const alert = await within(paintBar()).findByRole("alert");
  expect(alert).toHaveTextContent(
    "The event changed in another session. Reload and try again.",
  );
  expect(onEventSaved).not.toHaveBeenCalled();
  await userEvent.click(
    within(alert).getByRole("button", { name: "Reload latest event" }),
  );

  expect(onEventSaved).toHaveBeenCalledWith({ event: newerEvent });
  expect(reloadPage).not.toHaveBeenCalled();
  await waitFor(() => expect(blockedAlert()).toBeNull());
  // The unsaved mark gave way to the newer event's blocks.
  expect(editorCell(0)).toHaveAttribute("data-blocked-paint", "false");
  expect(editorCell(7)).toHaveAttribute("data-blocked-paint", "true");
  expect(screen.getByText("1 slots marked")).toBeInTheDocument();
  expect(blockedTimesDetails()).toHaveTextContent("1 slots blocked");
  expect(saveButton()).toBeDisabled();
});

test("the blocked-times draft keeps unsaved marks across an inline event edit", async () => {
  const onEventSaved = jest.fn();
  updateEvent.mockImplementation(async (_code, payload) => ({
    event: blockedWeeklyEvent(payload.blockedSlots, {
      name: "Updated scale event",
      version: payload.expectedVersion + 1,
    }),
    responsesReset: 0,
  }));
  renderStatefulTimeTable(blockedWeeklyEvent(), onEventSaved);
  await resultsAreCurrent();
  await openBlockedTimes();

  paintCell(0);
  paintCell(5);
  expect(screen.getByText("2 slots marked")).toBeInTheDocument();
  expect(blockedTimesSummary()).toHaveTextContent(
    "0 slots blocked · unsaved changes",
  );

  // Renaming through the inline editor bumps `version` but leaves the index
  // space and the stored blocks alone, so the paint survives.
  await userEvent.click(screen.getByRole("button", { name: "Edit event" }));
  await userEvent.click(screen.getByRole("button", { name: "Save changes" }));
  expect(await screen.findByText("Event changes saved.")).toBeInTheDocument();
  expect(onEventSaved).toHaveBeenCalledWith(
    expect.objectContaining({
      event: expect.objectContaining({ version: 5 }),
    }),
  );
  expect(editorCell(0)).toHaveAttribute("data-blocked-paint", "true");
  expect(editorCell(5)).toHaveAttribute("data-blocked-paint", "true");
  expect(screen.getByText("2 slots marked")).toBeInTheDocument();
  expect(saveButton()).toBeEnabled();
  expect(screen.queryByText(DISCARDED_MESSAGE)).not.toBeInTheDocument();

  // ...and the fresh version flows into the save, which then stores exactly
  // what was painted: nothing is discarded.
  await userEvent.click(saveButton());
  await waitFor(() =>
    expect(updateEvent).toHaveBeenCalledWith(
      "SCALE1",
      {
        blockedSlots: { "weekday:1": [0], "weekday:3": [1] },
        expectedVersion: 5,
      },
      "token",
    ),
  );
  expect(await screen.findByText("Blocked times saved.")).toBeInTheDocument();
  expect(screen.queryByText(DISCARDED_MESSAGE)).not.toBeInTheDocument();
  expect(editorCell(0)).toHaveAttribute("data-blocked-paint", "true");
  expect(editorCell(5)).toHaveAttribute("data-blocked-paint", "true");
  expect(saveButton()).toBeDisabled();
  expect(blockedTimesDetails()).toHaveTextContent("2 slots blocked");
  expect(blockedTimesSummary()).not.toHaveTextContent("unsaved changes");
});
