/**
 * @jest-environment jsdom
 */

import "@/__tests__/components/results/support/api-mocks";

import "@testing-library/jest-dom";

import { render, screen, within } from "@testing-library/react";
import { ResultsSnapshotPanel } from "@/components/schedule/OrganizerScalePanels";
import { fetchEventResults } from "@/lib/api/events";
import { resetPanel } from "@/__tests__/components/results/support/panel";
import { renderRanking } from "@/__tests__/components/results/fixtures/rankings";
import {
  DATED_NOW,
  datedRanked,
  datedRunnerUp,
  datedEvent,
} from "@/__tests__/components/results/fixtures/dates";
import {
  timeTableProps,
  toggleRecommendedTimes,
} from "@/__tests__/components/results/fixtures/time-table";

beforeEach(resetPanel);

test.each([
  [
    "no_viable_windows",
    { zeroWeightOnlyAvailability: false },
    "No time works yet",
    "No time works yet",
    "No upcoming 60-minute window has anyone free for all of it. Ask for more availability, unblock times, or shorten the meeting.",
  ],
  [
    "no_viable_windows",
    { zeroWeightOnlyAvailability: true },
    "No time works yet",
    "No time works yet",
    "No upcoming 60-minute window has anyone with a weight above 0 free for all of it. Some times suit only people weighted 0, who don't count toward the recommendations. Ask for more availability, unblock times, or shorten the meeting.",
  ],
  [
    "no_weighted_responses",
    {},
    "No weighted responses yet",
    "No one who counts has responded",
    "Everyone counted in the results so far has weight 0, so no time is recommended. Recommendations appear once someone with a weight above 0 is counted.",
  ],
  [
    "no_future_slots",
    {},
    "No upcoming times",
    "No upcoming times",
    "No upcoming open stretch fits a 60-minute meeting: the configured times have passed, are blocked, or leave gaps that are too short.",
  ],
  [
    "invalid_duration",
    {},
    "Meeting length doesn't fit",
    "Meeting length doesn't fit",
    "The meeting length must be a whole number of 30-minute slots.",
  ],
  [
    "waiting_for_submissions",
    {},
    "Waiting for responses",
    "Waiting for responses",
    "Recommendations appear once someone included in the results submits availability.",
  ],
])(
  "an empty ranked list names its reason: %s",
  async (status, extra, hint, title, body) => {
    const { rail } = await renderRanking([], { status, ...extra });
    expect(rail.querySelector(".time-table__section-hint")).toHaveTextContent(
      hint,
    );
    expect(
      within(rail).getByRole("heading", { level: 6, name: title }),
    ).toBeInTheDocument();
    expect(within(rail).getByText(body)).toBeInTheDocument();
  },
);

test("an older snapshot's 0% padding is neither listed nor outlined", async () => {
  const nowSpy = jest.spyOn(Date, "now").mockReturnValue(DATED_NOW);
  try {
    fetchEventResults.mockResolvedValue({
      status: "refreshing",
      requestedRevision: 7,
      computedRevision: 7,
      results: {
        countedResponseTotal: 3,
        channels: {
          inperson: {
            weighted: [0, 0.9, 0.9, 0],
            unweighted: [0, 0.8, 0.8, 0],
          },
        },
        // Ranked before rule version 2: the list was padded to its
        // length with windows nobody can attend.
        recommendations: [
          datedRanked,
          { ...datedRunnerUp, weightedAvailability: 0 },
        ],
        recommendationBasis: { status: "ready", maximumRecommendations: 10 },
      },
    });
    render(<ResultsSnapshotPanel {...timeTableProps(datedEvent)} />);
    await screen.findByText(/Showing the last calculated results meanwhile/);
    const rail = document.querySelector("details.organizer-recommended-times");
    await toggleRecommendedTimes();
    expect(rail.querySelectorAll(".ranked-chip")).toHaveLength(1);
    expect(rail.querySelector("summary")).toHaveTextContent(
      "1 recommended · best Thu 09:30–10:30",
    );
    expect(rail.querySelector(".ranked-chips__intro")).toHaveTextContent(
      "The calendar outlines every recommended time. Point at one to find it on the calendar; click one to select it.",
    );
    const outlines = document.querySelectorAll(
      ".meeting-calendar__block--rank",
    );
    expect(outlines).toHaveLength(1);
    expect(outlines[0]).toHaveAttribute("data-rank", "1");
  } finally {
    nowSpy.mockRestore();
  }
});
