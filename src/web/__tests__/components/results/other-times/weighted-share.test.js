/**
 * @jest-environment jsdom
 */

import "@/__tests__/components/results/support/api-mocks";

import "@testing-library/jest-dom";

import { resetPanel } from "@/__tests__/components/results/support/panel";
import {
  DATED_NOW,
  datedRanked,
  datedRunnerUp,
  datedEvent,
} from "@/__tests__/components/results/fixtures/dates";
import { fetchEventResults } from "@/lib/api/events";
import { render } from "@testing-library/react";
import {
  PickingTimeTable,
  openOtherTimes,
  otherChips,
  textsOf,
} from "@/__tests__/components/results/fixtures/other-times";
import { timeTableProps } from "@/__tests__/components/results/fixtures/time-table";
import { resultsAreCurrent } from "@/__tests__/components/results/support/freshness";
import userEvent from "@testing-library/user-event";
beforeEach(resetPanel);

test("Other times shows a recommended time's exact share and the rest at most their lowest slot's", async () => {
  const nowSpy = jest.spyOn(Date, "now").mockReturnValue(DATED_NOW);
  try {
    // Every slot of 09:00–10:00 is at least half free, yet only 45% of the
    // group (weighted) can attend all of it.
    fetchEventResults.mockResolvedValue({
      status: "fresh",
      requestedRevision: 7,
      computedRevision: 7,
      results: {
        countedResponseTotal: 3,
        channels: {
          inperson: {
            weighted: [0.5, 0.9, 0.9, 0.4],
            unweighted: [0.4, 0.8, 0.8, 0.3],
          },
        },
        recommendations: [
          { ...datedRanked, weightedAvailability: 0.7 },
          { ...datedRunnerUp, weightedAvailability: 0.45 },
        ],
      },
    });
    render(<PickingTimeTable {...timeTableProps(datedEvent)} />);
    await resultsAreCurrent(7);
    const other = await openOtherTimes();
    const chips = otherChips(other);
    expect(
      textsOf(chips.map((chip) => chip.querySelector(".ranked-chip__share"))),
    ).toEqual(["45% weighted", "70% weighted", "40% weighted"]);
    expect(chips[0]).toHaveAccessibleName(
      /^09:00\s*–10:00 45% weighted\s*, Thu, Aug 20, recommended #2, select this time$/,
    );
    const detail = () => other.querySelector(".ranked-chips__detail");
    expect(detail()).toHaveTextContent(
      /09:00–10:00 · 45% weighted · recommended #2$/,
    );
    await userEvent.hover(chips[2]);
    expect(detail()).toHaveTextContent(/10:00–11:00 · up to 40% weighted$/);
    // The chip under Recommended times prints the same figure.
    const rail = document.getElementById("organizer-recommended-times");
    expect(textsOf([...rail.querySelectorAll(".ranked-chip__share")])).toEqual([
      "70% weighted",
      "45% weighted",
    ]);
  } finally {
    nowSpy.mockRestore();
  }
});
