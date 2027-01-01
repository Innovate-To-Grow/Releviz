/**
 * @jest-environment jsdom
 */

import "@/__tests__/components/results/support/api-mocks";

import "@testing-library/jest-dom";

import { resultsAreCurrent } from "@/__tests__/components/results/support/freshness";
import { act, render, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { formatWeekLabel } from "@/lib/meetingWindows";
import { resetPanel } from "@/__tests__/components/results/support/panel";
import {
  DATED_NOW,
  datedEvent,
} from "@/__tests__/components/results/fixtures/dates";
import {
  mockEmptySnapshot,
  timeTableProps,
  toggleRecommendedTimes,
} from "@/__tests__/components/results/fixtures/time-table";
import {
  PickingTimeTable,
  openOtherTimes,
  otherChips,
  mockDatedSnapshot,
} from "@/__tests__/components/results/fixtures/other-times";
import { weeklyEvent } from "@/__tests__/components/results/fixtures/weekly";
import {
  calendarGrid,
  openBlockedTimes,
  blockedTimesSummary,
} from "@/__tests__/components/results/fixtures/blocked-times";

beforeEach(resetPanel);

test("Other times reopens on the day of the pick, and follows a pick made elsewhere", async () => {
  const nowSpy = jest.spyOn(Date, "now").mockReturnValue(DATED_NOW);
  try {
    mockEmptySnapshot();
    render(<PickingTimeTable {...timeTableProps(weeklyEvent)} />);
    await resultsAreCurrent();
    let other = await openOtherTimes();
    const stepper = () =>
      within(other).getByRole("group", { name: "Week shown" });
    const step = (name) =>
      userEvent.click(within(stepper()).getByRole("button", { name }));
    const dayButtons = () =>
      within(within(other).getByRole("group", { name: "Day" })).getAllByRole(
        "button",
      );
    const pressedDay = () =>
      dayButtons().find(
        (button) => button.getAttribute("aria-pressed") === "true",
      );

    // Pick Wednesday 19 August, 09:30, two weeks on.
    await step("Later days");
    await step("Later days");
    await userEvent.click(dayButtons()[1]);
    await userEvent.click(otherChips(other)[1]);
    expect(pressedDay()).toHaveAccessibleName(
      /Wed\s*Aug 19\s*, has the selected time$/,
    );

    // Browse elsewhere, close, reopen: back on the pick's week and day.
    await step("Earlier days");
    await step("Earlier days");
    expect(stepper()).toHaveTextContent(formatWeekLabel("2026-08-02"));
    await userEvent.click(other.querySelector(":scope > summary"));
    other = await openOtherTimes();
    expect(stepper()).toHaveTextContent(formatWeekLabel("2026-08-16"));
    expect(pressedDay()).toHaveTextContent(/Wed\s*Aug 19/);
    expect(otherChips(other)[1]).toHaveAttribute("aria-pressed", "true");

    // Stepping back a week takes the calendar there too, with the listed day
    // highlighted; a pick on the calendar (Monday 10 August, 09:00) is
    // then the list's day and time.
    await step("Earlier days");
    expect(stepper()).toHaveTextContent(formatWeekLabel("2026-08-09"));
    const focused = () =>
      calendarGrid().querySelector(".meeting-calendar__column-header--focus");
    await waitFor(() => expect(focused()).toHaveTextContent(/Mon\s*Aug 10/));
    await userEvent.click(calendarGrid().querySelector('[data-cell-idx="0"]'));
    await waitFor(() =>
      expect(otherChips(other)[0]).toHaveAttribute("aria-pressed", "true"),
    );
    expect(pressedDay()).toHaveTextContent(/Mon\s*Aug 10/);
  } finally {
    nowSpy.mockRestore();
  }
});

test("choosing a time shows on the time table: the day, the time pointed at, and the calendar kept in view", async () => {
  const nowSpy = jest.spyOn(Date, "now").mockReturnValue(DATED_NOW);
  try {
    mockDatedSnapshot();
    render(<PickingTimeTable {...timeTableProps(datedEvent)} />);
    await resultsAreCurrent(7);
    const results = document.querySelector(".meeting-results");
    const candidate = () =>
      document.querySelector(".meeting-calendar__block--candidate");
    const focusedHeader = () =>
      calendarGrid().querySelector(".meeting-calendar__column-header--focus");
    expect(results).not.toHaveClass("meeting-results--picking");
    expect(focusedHeader()).toBeNull();

    // Other times open: the calendar keeps in view and highlights its day.
    const other = await openOtherTimes();
    expect(results).toHaveClass("meeting-results--picking");
    await waitFor(() => expect(focusedHeader()).toHaveTextContent(/Aug 20/));
    expect(
      document.querySelector(".meeting-calendar__column-focus"),
    ).not.toBeNull();

    // The time under the pointer (or focus) is drawn on the calendar.
    const chips = otherChips(other);
    await userEvent.hover(chips[2]);
    expect(candidate()).toHaveTextContent("10:00 · 40%");
    expect(candidate()).toHaveStyle({
      "--rv-cal-row": "2",
      "--rv-cal-span": "2",
    });
    await userEvent.unhover(chips[2]);
    expect(candidate()).toBeNull();
    act(() => chips[0].focus());
    expect(candidate()).toHaveTextContent("09:00 · 50%");
    act(() => chips[0].blur());
    expect(candidate()).toBeNull();

    // Once picked, the time is the Selected block, not a second preview.
    await userEvent.click(chips[2]);
    await userEvent.hover(otherChips(other)[2]);
    expect(candidate()).toBeNull();
    expect(
      document.querySelector(".meeting-calendar__block--selected"),
    ).not.toBeNull();
    await userEvent.hover(otherChips(other)[1]);
    expect(candidate()).toHaveTextContent("09:30 · 90%");
    await userEvent.unhover(otherChips(other)[1]);

    // Closing it takes the highlight away; Recommended times alone also
    // keeps the calendar in view, but not while painting blocked times.
    await userEvent.click(other.querySelector(":scope > summary"));
    expect(focusedHeader()).toBeNull();
    expect(results).not.toHaveClass("meeting-results--picking");
    await toggleRecommendedTimes();
    expect(results).toHaveClass("meeting-results--picking");
    await openBlockedTimes();
    expect(results).not.toHaveClass("meeting-results--picking");
    await userEvent.click(blockedTimesSummary());

    // Closing Finalize closes both lists.
    await openOtherTimes();
    const finalize = document.getElementById("organizer-finalize");
    await userEvent.click(finalize.querySelector(":scope > summary"));
    expect(other).not.toHaveAttribute("open");
    expect(
      document.getElementById("organizer-recommended-times"),
    ).not.toHaveAttribute("open");
    expect(results).not.toHaveClass("meeting-results--picking");
  } finally {
    nowSpy.mockRestore();
  }
});
