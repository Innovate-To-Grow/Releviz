/**
 * @jest-environment jsdom
 */

import "@/__tests__/components/results/support/api-mocks";

import "@testing-library/jest-dom";

import { resultsAreCurrent } from "@/__tests__/components/results/support/freshness";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { resetPanel } from "@/__tests__/components/results/support/panel";
import { renderTimeTable } from "@/__tests__/components/results/fixtures/time-table";
import { weeklyEvent } from "@/__tests__/components/results/fixtures/weekly";
import {
  openBlockedTimes,
  paintBar,
  blockedTimesDetails,
  STEP_DESCRIPTION,
  paintCell,
  blockedTimesSummary,
  editorCell,
} from "@/__tests__/components/results/fixtures/blocked-times";

beforeEach(resetPanel);

test("the blocked-times tools sit in a bar under the calendar only while the step is open", async () => {
  renderTimeTable(weeklyEvent);
  await resultsAreCurrent();
  expect(
    screen.queryByRole("region", { name: "Blocked times tools" }),
  ).not.toBeInTheDocument();

  await openBlockedTimes();
  const bar = paintBar();
  // Right under the calendar, before the steps, so it stays with the surface.
  expect(bar.previousElementSibling).toHaveClass("meeting-calendar");
  expect(bar.nextElementSibling).toHaveClass("time-table__sections");
  expect(
    within(bar).getByRole("group", { name: "Mark times as" }),
  ).toBeInTheDocument();
  expect(
    within(bar).getByRole("button", { name: "Save blocked times" }),
  ).toBeInTheDocument();
  expect(within(bar).getByText("0 slots marked")).toBeInTheDocument();
  // The step itself only explains the mode.
  expect(
    within(blockedTimesDetails()).queryByRole("button", {
      name: "Save blocked times",
    }),
  ).not.toBeInTheDocument();
  expect(
    within(blockedTimesDetails()).getByText(STEP_DESCRIPTION),
  ).toBeInTheDocument();

  // Close closes the step: the bar goes, the draft stays, and focus lands on
  // the step's summary instead of falling off the unmounted button.
  paintCell(2);
  await userEvent.click(within(bar).getByRole("button", { name: "Close" }));
  expect(blockedTimesDetails()).not.toHaveAttribute("open");
  expect(
    screen.queryByRole("region", { name: "Blocked times tools" }),
  ).not.toBeInTheDocument();
  await waitFor(() => expect(blockedTimesSummary()).toHaveFocus());
  expect(blockedTimesSummary()).toHaveTextContent("unsaved changes");
  await openBlockedTimes();
  expect(editorCell(2)).toHaveAttribute("data-blocked-paint", "true");
  expect(within(paintBar()).getByText("1 slots marked")).toBeInTheDocument();
});

test("painting on the calendar never picks a window", async () => {
  const onSelect = jest.fn();
  renderTimeTable(weeklyEvent, { onSelect });
  await resultsAreCurrent();
  await openBlockedTimes();

  paintCell(1);
  await userEvent.click(editorCell(1));
  fireEvent.keyDown(editorCell(1), { key: "Enter" });
  fireEvent.keyDown(editorCell(1), { key: " " });
  expect(onSelect).not.toHaveBeenCalled();
  expect(editorCell(1)).toHaveAttribute("data-blocked-paint", "true");
  const finalize = document.getElementById("organizer-finalize");
  expect(finalize).not.toHaveAttribute("open");
  expect(finalize).toHaveTextContent("No time selected yet");
});
