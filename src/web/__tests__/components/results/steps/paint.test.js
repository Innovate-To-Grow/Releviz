/**
 * @jest-environment jsdom
 */

import "@/__tests__/components/results/support/api-mocks";

import "@testing-library/jest-dom";

import { resultsAreCurrent } from "@/__tests__/components/results/support/freshness";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ResultsSnapshotPanel } from "@/components/schedule/OrganizerScalePanels";
import { selectionFromRecommendation } from "@/lib/meetingWindows";
import { resetPanel } from "@/__tests__/components/results/support/panel";
import {
  DATED_NOW,
  datedRanked,
  datedEvent,
} from "@/__tests__/components/results/fixtures/dates";
import { mockDatedSnapshot } from "@/__tests__/components/results/fixtures/other-times";
import {
  timeTableProps,
  toggleRecommendedTimes,
} from "@/__tests__/components/results/fixtures/time-table";
import {
  openBlockedTimes,
  blockedTimesSummary,
  blockedTimesDetails,
} from "@/__tests__/components/results/fixtures/blocked-times";

beforeEach(resetPanel);

test("opening Blocked times hides the ranked outlines and the pick until it closes", async () => {
  const nowSpy = jest.spyOn(Date, "now").mockReturnValue(DATED_NOW);
  try {
    mockDatedSnapshot();
    const selection = selectionFromRecommendation(datedRanked, datedEvent, {
      now: DATED_NOW,
    });
    render(
      <ResultsSnapshotPanel {...timeTableProps(datedEvent, { selection })} />,
    );
    await resultsAreCurrent(7);
    const rankBlock = () =>
      document.querySelector(".meeting-calendar__block--rank");
    const selectedBlock = () =>
      document.querySelector(".meeting-calendar__block--selected");
    const rail = document.querySelector("details.organizer-recommended-times");

    expect(selectedBlock()).not.toBeNull();
    await toggleRecommendedTimes();
    expect(rankBlock()).not.toBeNull();

    await openBlockedTimes();
    expect(rankBlock()).toBeNull();
    expect(selectedBlock()).toBeNull();
    expect(screen.queryByText("Recommended time")).not.toBeInTheDocument();
    expect(rail).toHaveAttribute("open");

    await userEvent.click(blockedTimesSummary());
    expect(blockedTimesDetails()).not.toHaveAttribute("open");
    expect(rankBlock()).not.toBeNull();
    expect(selectedBlock()).not.toBeNull();
    expect(screen.getByText("Recommended time")).toBeInTheDocument();
  } finally {
    nowSpy.mockRestore();
  }
});
