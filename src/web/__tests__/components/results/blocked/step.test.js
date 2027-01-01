/**
 * @jest-environment jsdom
 */

import "@/__tests__/components/results/support/api-mocks";

import "@testing-library/jest-dom";

import { resultsAreCurrent } from "@/__tests__/components/results/support/freshness";
import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { resetPanel } from "@/__tests__/components/results/support/panel";
import { renderTimeTable } from "@/__tests__/components/results/fixtures/time-table";
import {
  weeklyEvent,
  blockedWeeklyEvent,
} from "@/__tests__/components/results/fixtures/weekly";
import {
  blockedTimesDetails,
  calendarGrid,
  openBlockedTimes,
  STEP_DESCRIPTION,
  saveButton,
  editorCell,
  blockedTimesSummary,
} from "@/__tests__/components/results/fixtures/blocked-times";

beforeEach(resetPanel);

test("the blocked-times step starts closed and turns the calendar into the paint surface while open", async () => {
  const { unmount } = renderTimeTable(weeklyEvent);
  await resultsAreCurrent();

  const details = blockedTimesDetails();
  expect(details).not.toHaveAttribute("open");
  expect(details).toHaveAttribute(
    "aria-labelledby",
    "organizer-blocked-times-heading",
  );
  expect(
    within(details.querySelector("summary")).getByRole("heading", {
      level: 4,
      name: "Blocked times",
    }),
  ).toHaveAttribute("id", "organizer-blocked-times-heading");
  expect(details).toHaveTextContent("0 slots blocked");
  // One grid, the calendar: no second "Blocked times" grid, and no paint
  // attributes while the step is closed.
  expect(screen.getAllByRole("grid")).toHaveLength(1);
  expect(
    screen.queryByRole("grid", { name: "Blocked times" }),
  ).not.toBeInTheDocument();
  expect(document.querySelector("[data-blocked-paint]")).toBeNull();
  expect(calendarGrid().getAttribute("aria-label")).not.toMatch(
    /marking blocked times/,
  );

  await openBlockedTimes();
  expect(calendarGrid()).toHaveAccessibleName(/, marking blocked times$/);
  expect(calendarGrid()).toHaveAttribute("aria-multiselectable", "true");
  expect(calendarGrid()).not.toHaveAttribute("aria-readonly");
  const calendar = document.querySelector(".meeting-calendar");
  expect(calendar).toHaveClass("meeting-calendar--painting");
  expect(calendar).toHaveAttribute("data-mode", "blocked-editing");
  expect(calendarGrid().querySelectorAll("[data-blocked-paint]")).toHaveLength(
    8,
  );
  expect(screen.getByText(STEP_DESCRIPTION)).toBeInTheDocument();
  // The grid is named without a second visible "Blocked times" heading.
  expect(
    screen.getAllByRole("heading", { level: 4, name: "Blocked times" }),
  ).toHaveLength(1);
  expect(
    screen.getByRole("group", { name: "Mark times as" }),
  ).toBeInTheDocument();
  // The brushes carry a visible label and a swatch each, like every other
  // "Mark times as" toolbar.
  expect(screen.getByText("Mark times as")).toHaveClass(
    "schedule-toolbar__label",
  );
  expect(
    screen
      .getByRole("button", { name: "Blocked" })
      .querySelector(".availability-swatch--blocked-paint"),
  ).toHaveTextContent("✕");
  expect(
    screen
      .getByRole("button", { name: "Open" })
      .querySelector(".availability-swatch--open"),
  ).toBeEmptyDOMElement();
  expect(screen.getByRole("button", { name: "Blocked" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  expect(screen.getByRole("button", { name: "Open" })).toHaveAttribute(
    "aria-pressed",
    "false",
  );
  // Nothing to save yet: the marks match the stored (empty) blocks.
  expect(saveButton()).toBeDisabled();
  expect(screen.getByRole("button", { name: "Clear all" })).toBeEnabled();
  expect(screen.getByText("0 slots marked")).not.toHaveAttribute("role");
  // The toolbar and the legend speak the painting vocabulary meanwhile.
  expect(screen.getByText("Marking blocked times")).toBeInTheDocument();
  expect(
    screen.queryByRole("group", { name: "Shading" }),
  ).not.toBeInTheDocument();
  const legend = screen.getByRole("list", { name: "Calendar legend" });
  expect(legend).toHaveTextContent("Blocked");
  expect(legend).toHaveTextContent("Open");
  expect(legend).not.toHaveTextContent("Selected window");
  expect(
    screen.getByText("Blocked times repeat every week."),
  ).toBeInTheDocument();
  unmount();

  // The API always emits `blockedSlots: {}` for a fresh event (truthy, but
  // empty): still closed, still nothing to save.
  const { unmount: unmountEmpty } = renderTimeTable(blockedWeeklyEvent({}));
  await resultsAreCurrent();
  expect(blockedTimesDetails()).not.toHaveAttribute("open");
  expect(blockedTimesDetails()).toHaveTextContent("0 slots blocked");
  await openBlockedTimes();
  expect(saveButton()).toBeDisabled();
  unmountEmpty();

  renderTimeTable(blockedWeeklyEvent({ "weekday:1": [1], "weekday:3": [2] }));
  await resultsAreCurrent();
  expect(blockedTimesDetails()).not.toHaveAttribute("open");
  expect(blockedTimesDetails()).toHaveTextContent("2 slots blocked");
  // Closed: the calendar shows the stored blocks as blocked slots.
  expect(editorCell(1)).toHaveAttribute("data-blocked-slot", "true");
  expect(editorCell(1)).not.toHaveAttribute("data-blocked-paint");

  await openBlockedTimes();
  // Open: the stored blocks hydrate the marks (slot 1 on Mon, slot 6 on Wed),
  // drawn as paint on a neutral surface with no pick state left on the cell.
  expect(editorCell(1)).toHaveAttribute("data-blocked-paint", "true");
  expect(editorCell(1)).toHaveAttribute("aria-selected", "true");
  expect(editorCell(1)).toHaveAttribute(
    "aria-label",
    "Mon (every week), 9:30 AM – 10:00 AM, blocked",
  );
  expect(editorCell(1)).not.toHaveAttribute("data-state");
  expect(editorCell(1)).not.toHaveAttribute("data-level");
  expect(editorCell(1)).not.toHaveAttribute("data-blocked-slot");
  expect(editorCell(1)).not.toHaveAttribute("aria-disabled");
  expect(editorCell(1).style.backgroundColor).toBe("");
  expect(
    editorCell(1).querySelector(".meeting-calendar__cell-value"),
  ).toHaveTextContent("✕");
  expect(editorCell(6)).toHaveAttribute("data-blocked-paint", "true");
  expect(editorCell(0)).toHaveAttribute("data-blocked-paint", "false");
  expect(editorCell(0)).toHaveAttribute("aria-selected", "false");
  expect(editorCell(0)).toHaveAttribute(
    "aria-label",
    "Mon (every week), 9:00 AM – 9:30 AM, open",
  );
  expect(screen.getByText("2 slots marked")).toBeInTheDocument();

  // Closing the step hands the calendar back to the picker.
  await userEvent.click(blockedTimesSummary());
  expect(blockedTimesDetails()).not.toHaveAttribute("open");
  expect(calendarGrid().getAttribute("aria-label")).not.toMatch(
    /marking blocked times/,
  );
  expect(editorCell(1)).toHaveAttribute("data-blocked-slot", "true");
  expect(calendarGrid().querySelector("[data-blocked-paint]")).toBeNull();
  expect(blockedTimesDetails()).toHaveTextContent("2 slots blocked");
});
