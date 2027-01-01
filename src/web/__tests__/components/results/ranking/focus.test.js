/**
 * @jest-environment jsdom
 */

import "@/__tests__/components/results/support/api-mocks";

import "@testing-library/jest-dom";

import { resultsAreCurrent } from "@/__tests__/components/results/support/freshness";
import { act, render, within } from "@testing-library/react";
import { createRef } from "react";
import { ResultsSnapshotPanel } from "@/components/schedule/OrganizerScalePanels";
import { fetchEventResults } from "@/lib/api/events";
import { resetPanel } from "@/__tests__/components/results/support/panel";
import {
  DATED_NOW,
  datedEvent,
} from "@/__tests__/components/results/fixtures/dates";
import { reRankedSnapshot } from "@/__tests__/components/results/fixtures/rankings";
import {
  timeTableProps,
  toggleRecommendedTimes,
} from "@/__tests__/components/results/fixtures/time-table";

beforeEach(resetPanel);

test("a focused recommended time keeps its highlight and focus when a live update re-ranks it", async () => {
  const nowSpy = jest.spyOn(Date, "now").mockReturnValue(DATED_NOW);
  try {
    fetchEventResults.mockResolvedValueOnce(
      reRankedSnapshot(["09:00", "10:00"]),
    );
    const panel = createRef();
    render(
      <ResultsSnapshotPanel ref={panel} {...timeTableProps(datedEvent)} />,
    );
    await resultsAreCurrent(7);
    await toggleRecommendedTimes();
    const rail = document.querySelector("details.organizer-recommended-times");
    const chipFor = (label) =>
      within(rail).getByRole("button", {
        name: (name) => name.includes(label),
      });
    const highlighted = () =>
      document.querySelector(".meeting-calendar__block--highlight");

    act(() => chipFor("Thu 10:00–11:00").focus());
    expect(highlighted()).toHaveAttribute("data-rank", "2");
    expect(rail.querySelector(".ranked-chips__detail")).toHaveTextContent(
      "#2 Thu 10:00–11:00",
    );

    // The same time becomes #1: the highlight and the detail line follow
    // it, and focus stays on its chip.
    fetchEventResults.mockResolvedValueOnce(
      reRankedSnapshot(["10:00", "09:00"]),
    );
    await act(async () => {
      await panel.current.refresh("token", { silent: true });
    });
    expect(chipFor("Thu 10:00–11:00")).toHaveFocus();
    expect(highlighted()).toHaveAttribute("data-rank", "1");
    expect(rail.querySelector(".ranked-chips__detail")).toHaveTextContent(
      "#1 Thu 10:00–11:00",
    );

    // Dropped from the list: focus moves to the list's summary and the
    // calendar emphasizes nothing.
    fetchEventResults.mockResolvedValueOnce(reRankedSnapshot(["09:00"]));
    await act(async () => {
      await panel.current.refresh("token", { silent: true });
    });
    expect(rail.querySelector(":scope > summary")).toHaveFocus();
    expect(highlighted()).toBeNull();
    expect(rail.querySelector(".ranked-chips__detail")).toHaveTextContent(
      "#1 Thu 09:00–10:00",
    );
  } finally {
    nowSpy.mockRestore();
  }
});
