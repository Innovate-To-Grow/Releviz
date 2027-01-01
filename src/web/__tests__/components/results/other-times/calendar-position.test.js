/**
 * @jest-environment jsdom
 */

import "@/__tests__/components/results/support/api-mocks";

import "@testing-library/jest-dom";

import { resultsAreCurrent } from "@/__tests__/components/results/support/freshness";
import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createRef } from "react";
import { formatWeekLabel } from "@/lib/meetingWindows";
import { resetPanel } from "@/__tests__/components/results/support/panel";
import {
  mockEmptySnapshot,
  timeTableProps,
} from "@/__tests__/components/results/fixtures/time-table";
import {
  PickingTimeTable,
  openOtherTimes,
} from "@/__tests__/components/results/fixtures/other-times";
import { weeklyEvent } from "@/__tests__/components/results/fixtures/weekly";
import {
  calendarGrid,
  openBlockedTimes,
} from "@/__tests__/components/results/fixtures/blocked-times";

beforeEach(resetPanel);

test("the calendar stays where the organizer puts it; only Other times' own browsing moves it", async () => {
  const nowSpy = jest
    .spyOn(Date, "now")
    .mockReturnValue(Date.parse("2026-08-03T08:50:00Z"));
  try {
    mockEmptySnapshot();
    const panelRef = createRef();
    render(
      <PickingTimeTable panelRef={panelRef} {...timeTableProps(weeklyEvent)} />,
    );
    await resultsAreCurrent();
    const shownWeek = () =>
      within(calendarGrid())
        .getAllByRole("columnheader")
        .slice(1)
        .map((header) => header.textContent.trim());
    const other = await openOtherTimes();
    // Opening takes the calendar to the day listed: Monday 3 August.
    await waitFor(() => expect(shownWeek()[0]).toMatch(/Aug 3/));

    // The organizer moves the calendar on by hand...
    await userEvent.click(screen.getByRole("button", { name: "Next week" }));
    await waitFor(() => expect(shownWeek()[0]).toMatch(/Aug 10/));
    // ...and a reload after 09:00 (the listed day's first time passes)
    // leaves it there.
    nowSpy.mockReturnValue(Date.parse("2026-08-03T09:35:00Z"));
    await act(async () => {
      await panelRef.current.refresh("token", { silent: true });
    });
    expect(shownWeek()[0]).toMatch(/Aug 10/);

    // A pick on the calendar (Wednesday 12 August, 10:00): the list follows
    // it, the calendar stays, and the picked cell keeps the tab stop.
    await userEvent.click(calendarGrid().querySelector('[data-cell-idx="6"]'));
    const pressedDay = () =>
      within(within(other).getByRole("group", { name: "Day" }))
        .getAllByRole("button")
        .find((button) => button.getAttribute("aria-pressed") === "true");
    await waitFor(() => expect(pressedDay()).toHaveTextContent(/Wed\s*Aug 12/));
    expect(shownWeek()[0]).toMatch(/Aug 10/);
    expect(calendarGrid().querySelector('[data-cell-idx="6"]').tabIndex).toBe(
      0,
    );

    // Browsing in Other times moves the calendar, not the tab stop.
    await userEvent.click(
      within(
        within(other).getByRole("group", { name: "Week shown" }),
      ).getByRole("button", { name: "Later days" }),
    );
    await waitFor(() => expect(shownWeek()[0]).toMatch(/Aug 17/));
    expect(pressedDay()).toHaveTextContent(/Mon\s*Aug 17/);
    expect(
      calendarGrid().querySelector('[role="gridcell"][tabindex="0"]').dataset
        .cellIdx,
    ).toBe("6");
    expect(within(other).getByRole("status")).toHaveTextContent("");

    // When the calendar is already on that week, the list announces the
    // step itself (the calendar's range label does not change).
    await userEvent.click(screen.getByRole("button", { name: "Next week" }));
    await waitFor(() => expect(shownWeek()[0]).toMatch(/Aug 24/));
    await userEvent.click(
      within(
        within(other).getByRole("group", { name: "Week shown" }),
      ).getByRole("button", { name: "Later days" }),
    );
    expect(within(other).getByRole("status")).toHaveTextContent(
      `Showing ${formatWeekLabel("2026-08-23")}.`,
    );

    // While blocked times are painted, browsing here leaves the paint
    // surface where it is.
    await openBlockedTimes();
    await userEvent.click(
      within(
        within(other).getByRole("group", { name: "Week shown" }),
      ).getByRole("button", { name: "Earlier days" }),
    );
    expect(shownWeek()[0]).toMatch(/Aug 24/);
  } finally {
    nowSpy.mockRestore();
  }
});
