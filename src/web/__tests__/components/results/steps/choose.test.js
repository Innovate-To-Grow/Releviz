/**
 * @jest-environment jsdom
 */

import "@/__tests__/components/results/support/api-mocks";

import "@testing-library/jest-dom";

import { resultsAreCurrent } from "@/__tests__/components/results/support/freshness";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ResultsSnapshotPanel } from "@/components/schedule/OrganizerScalePanels";
import { resetPanel } from "@/__tests__/components/results/support/panel";
import {
  DATED_NOW,
  datedEvent,
  datedRanked,
} from "@/__tests__/components/results/fixtures/dates";
import { mockDatedSnapshot } from "@/__tests__/components/results/fixtures/other-times";
import {
  timeTableProps,
  toggleRecommendedTimes,
} from "@/__tests__/components/results/fixtures/time-table";
import {
  openBlockedTimes,
  paintCell,
  editorCell,
  blockedTimesDetails,
  calendarGrid,
  blockedTimesSummary,
} from "@/__tests__/components/results/fixtures/blocked-times";

beforeEach(resetPanel);

test("choosing a ranked window leaves painting mode and keeps the draft", async () => {
  const nowSpy = jest.spyOn(Date, "now").mockReturnValue(DATED_NOW);
  try {
    mockDatedSnapshot();
    const onChoose = jest.fn();
    render(
      <ResultsSnapshotPanel {...timeTableProps(datedEvent, { onChoose })} />,
    );
    await resultsAreCurrent(7);

    await openBlockedTimes();
    paintCell(0);
    expect(editorCell(0)).toHaveAttribute("data-blocked-paint", "true");
    const rail = document.querySelector("details.organizer-recommended-times");
    await toggleRecommendedTimes();
    await userEvent.click(
      screen.getAllByRole("button", { name: /choose this time/i })[0],
    );

    expect(onChoose).toHaveBeenCalledWith(datedRanked);
    // The pick needs the picker: the step closes, the draft stays.
    expect(blockedTimesDetails()).not.toHaveAttribute("open");
    expect(calendarGrid().getAttribute("aria-label")).not.toMatch(
      /marking blocked times/,
    );
    expect(blockedTimesSummary()).toHaveTextContent("unsaved changes");
    await openBlockedTimes();
    expect(editorCell(0)).toHaveAttribute("data-blocked-paint", "true");
    expect(screen.getByText("1 slots marked")).toBeInTheDocument();
  } finally {
    nowSpy.mockRestore();
  }
});
