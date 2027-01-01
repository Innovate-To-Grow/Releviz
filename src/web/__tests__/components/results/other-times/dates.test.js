/**
 * @jest-environment jsdom
 */

import "@/__tests__/components/results/support/api-mocks";

import "@testing-library/jest-dom";

import { resultsAreCurrent } from "@/__tests__/components/results/support/freshness";
import { render, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ResultsSnapshotPanel } from "@/components/schedule/OrganizerScalePanels";
import { resetPanel } from "@/__tests__/components/results/support/panel";
import {
  DATED_NOW,
  datedEvent,
  nineDateEvent,
} from "@/__tests__/components/results/fixtures/dates";
import {
  mockDatedSnapshot,
  PickingTimeTable,
  openOtherTimes,
  otherChips,
} from "@/__tests__/components/results/fixtures/other-times";
import {
  timeTableProps,
  mockEmptySnapshot,
} from "@/__tests__/components/results/fixtures/time-table";

beforeEach(resetPanel);

test("Other times marks a pick only in its own format", async () => {
  const nowSpy = jest.spyOn(Date, "now").mockReturnValue(DATED_NOW);
  try {
    mockDatedSnapshot();
    render(
      <PickingTimeTable
        {...timeTableProps({ ...datedEvent, mode: "mixed" })}
      />,
    );
    await resultsAreCurrent(7);
    const other = await openOtherTimes();
    await userEvent.click(otherChips(other)[0]);
    expect(otherChips(other)[0]).toHaveAttribute("aria-pressed", "true");
    expect(other.querySelector(".day-chip__pick")).not.toBeNull();

    // The same window in the other format is not the pick.
    await userEvent.click(
      within(within(other).getByRole("group", { name: "Format" })).getByRole(
        "button",
        { name: "Virtual" },
      ),
    );
    expect(
      otherChips(other).map((chip) => chip.getAttribute("aria-pressed")),
    ).toEqual(["false", "false", "false"]);
    expect(other.querySelector(".day-chip__pick")).toBeNull();
  } finally {
    nowSpy.mockRestore();
  }
});

test("Other times pages dates like the calendar, and the pages stay put as dates pass", async () => {
  const nowSpy = jest.spyOn(Date, "now").mockReturnValue(DATED_NOW);
  try {
    mockEmptySnapshot();
    const { unmount } = render(
      <ResultsSnapshotPanel {...timeTableProps(nineDateEvent)} />,
    );
    await resultsAreCurrent();
    let other = await openOtherTimes();
    let stepper = within(other).getByRole("group", { name: "Dates shown" });
    expect(stepper).toHaveTextContent("Aug 20 – Aug 26, 2026");
    await userEvent.click(
      within(stepper).getByRole("button", { name: "Later days" }),
    );
    expect(stepper).toHaveTextContent("Aug 27 – Aug 28, 2026");
    expect(
      within(within(other).getByRole("group", { name: "Day" })).getAllByRole(
        "button",
      ),
    ).toHaveLength(2);
    unmount();

    // With 20 August over, the first page is still the calendar's first
    // (dates 1–7), now showing six of them.
    nowSpy.mockReturnValue(Date.parse("2026-08-21T00:00:00Z"));
    mockEmptySnapshot();
    render(<ResultsSnapshotPanel {...timeTableProps(nineDateEvent)} />);
    await resultsAreCurrent();
    other = await openOtherTimes();
    stepper = within(other).getByRole("group", { name: "Dates shown" });
    expect(stepper).toHaveTextContent("Aug 21 – Aug 26, 2026");
  } finally {
    nowSpy.mockRestore();
  }
});
