/**
 * @jest-environment jsdom
 */

import "@/__tests__/components/results/support/api-mocks";

import "@testing-library/jest-dom";

import { resultsAreCurrent } from "@/__tests__/components/results/support/freshness";
import { fireEvent, render, within } from "@testing-library/react";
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

test("ranked windows are compact chips that highlight their window on the calendar", async () => {
  const nowSpy = jest.spyOn(Date, "now").mockReturnValue(DATED_NOW);
  try {
    mockDatedSnapshot();
    const props = timeTableProps(datedEvent);
    render(<ResultsSnapshotPanel {...props} />);
    await resultsAreCurrent(7);
    const rail = document.querySelector("details.organizer-recommended-times");
    await toggleRecommendedTimes();

    // One chip per candidate: rank, window, weighted share; the rest of the
    // figures are in the accessible name and in the detail line below.
    const chips = within(rail).getAllByRole("button", {
      name: /choose this time/i,
    });
    expect(chips).toHaveLength(2);
    const [best, runnerUp] = chips;
    expect(best).toHaveClass("ranked-chip", "ranked-chip--best");
    expect(runnerUp).not.toHaveClass("ranked-chip--best");
    expect(best.querySelector(".ranked-chip__rank")).toHaveTextContent("#1");
    expect(best.querySelector(".ranked-chip__title")).toHaveTextContent(
      "Thu 09:30–10:30",
    );
    expect(best.querySelector(".ranked-chip__share")).toHaveTextContent("90%");
    // The name is built from the inline text as a browser reads it: spaces
    // between the parts, no tooltip repeating it.
    expect(best).toHaveAccessibleName(
      /^#1 Thu 09:30–10:30 90% weighted\s*, 80% unweighted, 3 fully available, best match, choose this time$/,
    );
    expect(best).not.toHaveAttribute("title");
    expect(best).toHaveAttribute("aria-pressed", "false");
    expect(within(rail).queryByText("Weighted")).not.toBeInTheDocument();

    // The detail line spells out the best candidate until a chip is pointed
    // at or focused, then follows it; the calendar emphasizes that window.
    const detail = () => rail.querySelector(".ranked-chips__detail");
    const block = (rank) =>
      document.querySelector(
        `.meeting-calendar__block--rank[data-rank="${rank}"]`,
      );
    expect(detail()).toHaveAttribute("data-rank", "1");
    expect(detail()).toHaveTextContent(
      "#1 Thu 09:30–10:30 · Thu, Aug 20, 2026, 9:30 AM – Thu, Aug 20, 2026, 10:30 AM · 90% weighted · 80% unweighted · 3 fully available",
    );
    expect(block(1)).not.toHaveClass("meeting-calendar__block--highlight");
    fireEvent.pointerEnter(runnerUp);
    expect(detail()).toHaveAttribute("data-rank", "2");
    expect(detail()).toHaveTextContent(
      "#2 Thu 09:00–10:00 · Thu, Aug 20, 2026, 9:00 AM – Thu, Aug 20, 2026, 10:00 AM · 50% weighted · 40% unweighted · 1 fully available",
    );
    expect(block(2)).toHaveClass("meeting-calendar__block--highlight");
    expect(block(1)).not.toHaveClass("meeting-calendar__block--highlight");
    fireEvent.pointerLeave(runnerUp);
    expect(detail()).toHaveAttribute("data-rank", "1");
    expect(block(2)).not.toHaveClass("meeting-calendar__block--highlight");
    fireEvent.focus(runnerUp);
    expect(block(2)).toHaveClass("meeting-calendar__block--highlight");
    fireEvent.blur(runnerUp);
    expect(block(2)).not.toHaveClass("meeting-calendar__block--highlight");
    // A click alone may arrive without a preceding browser focus event.
    fireEvent.click(runnerUp);
    expect(runnerUp).toHaveFocus();
    expect(props.onChoose).toHaveBeenCalledTimes(1);
  } finally {
    nowSpy.mockRestore();
  }
});
