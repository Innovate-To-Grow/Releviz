/**
 * @jest-environment jsdom
 */

import "@/__tests__/components/results/support/api-mocks";

import "@testing-library/jest-dom";

import { resultsAreCurrent } from "@/__tests__/components/results/support/freshness";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ResultsSnapshotPanel } from "@/components/schedule/OrganizerScalePanels";
import { resetPanel } from "@/__tests__/components/results/support/panel";
import {
  DATED_NOW,
  datedEvent,
} from "@/__tests__/components/results/fixtures/dates";
import { mockDatedSnapshot } from "@/__tests__/components/results/fixtures/other-times";
import {
  timeTableProps,
  toggleRecommendedTimes,
} from "@/__tests__/components/results/fixtures/time-table";

beforeEach(resetPanel);

test("the calendar draws the ranked windows only while the ranked list is open", async () => {
  const nowSpy = jest.spyOn(Date, "now").mockReturnValue(DATED_NOW);
  const onSelect = jest.fn();

  try {
    mockDatedSnapshot();
    render(
      <ResultsSnapshotPanel {...timeTableProps(datedEvent, { onSelect })} />,
    );
    await resultsAreCurrent(7);
    const grid = screen.getByRole("grid", { name: /^Meeting time calendar/ });
    const cell = (index) => grid.querySelector(`[data-cell-idx="${index}"]`);
    const rankBlock = () =>
      document.querySelector(".meeting-calendar__block--rank");

    // Closed list: no outline, no badge, no legend entry, no rank in the
    // cell's description...
    const rail = document.querySelector("details.organizer-recommended-times");
    expect(rail).not.toHaveAttribute("open");
    expect(rankBlock()).toBeNull();
    expect(screen.queryByText("Recommended time")).not.toBeInTheDocument();
    expect(cell(1).getAttribute("aria-label")).not.toContain(
      "Inside recommended time",
    );
    // ...but a pick inside the window is still the ranked window.
    await userEvent.click(cell(1));
    expect(onSelect).toHaveBeenCalledWith(
      expect.objectContaining({
        slotIndices: [1, 2],
        metrics: expect.objectContaining({ exact: true, rank: 1 }),
      }),
    );

    await toggleRecommendedTimes();
    expect(rail).toHaveAttribute("open");
    expect(rankBlock()).toHaveAttribute("data-rank", "1");
    expect(
      rankBlock().querySelector(".meeting-calendar__rank"),
    ).toHaveTextContent("#1");
    expect(screen.getByText("Recommended time")).toBeInTheDocument();
    expect(cell(1).getAttribute("aria-label")).toContain(
      "Inside recommended time #1.",
    );

    await toggleRecommendedTimes();
    expect(rail).not.toHaveAttribute("open");
    expect(rankBlock()).toBeNull();
    expect(screen.queryByText("Recommended time")).not.toBeInTheDocument();

    // Closing Finalize with the list open takes the outlines away too.
    await toggleRecommendedTimes();
    expect(rankBlock()).not.toBeNull();
    const finalize = document.getElementById("organizer-finalize");
    await userEvent.click(finalize.querySelector(":scope > summary"));
    expect(finalize).not.toHaveAttribute("open");
    await waitFor(() => expect(rankBlock()).toBeNull());
    expect(rail).not.toHaveAttribute("open");
  } finally {
    nowSpy.mockRestore();
  }
});
