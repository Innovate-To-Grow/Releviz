/**
 * @jest-environment jsdom
 */

import "@/__tests__/components/results/support/api-mocks";

import "@testing-library/jest-dom";

import {
  RANKING_OTHER_TIMES,
  RANKING_SHARES,
} from "@/__tests__/components/results/fixtures/rankings";
import { within } from "@testing-library/react";
import { resetPanel } from "@/__tests__/components/results/support/panel";
import {
  rankedAt,
  renderRanking,
  RANKING_RULE,
  RANKING_POINTER,
} from "@/__tests__/components/results/fixtures/rankings";

beforeEach(resetPanel);

test.each([
  [
    "every other time overlaps or suits nobody",
    [rankedAt(1, 1), rankedAt(2, 0.75)],
    { listEnd: "noMoreWindows", bestWeightedAvailability: 1 },
    "Every other upcoming time overlaps one of these or scores 0% weighted.",
  ],
  [
    "a single window",
    [rankedAt(1, 1)],
    { listEnd: "noMoreWindows", bestWeightedAvailability: 1 },
    "Every other upcoming time overlaps this one or scores 0% weighted.",
  ],
  [
    "the next option falls under half of the best",
    [rankedAt(1, 1), rankedAt(2, 0.8571)],
    {
      listEnd: "belowFloor",
      bestWeightedAvailability: 1,
      weightedAvailabilityFloor: 0.5,
      nextWeightedAvailability: 0.4286,
    },
    `The next option drops to 43% weighted, under half of the best. ${RANKING_OTHER_TIMES}`,
  ],
  [
    "the next option rounds to the floor",
    [rankedAt(1, 1), rankedAt(2, 0.5025)],
    {
      listEnd: "belowFloor",
      bestWeightedAvailability: 1,
      weightedAvailabilityFloor: 0.5,
      nextWeightedAvailability: 0.4975,
    },
    `The next option drops to 49.7% weighted, under half of the best. ${RANKING_OTHER_TIMES}`,
  ],
  [
    "a best window under half of the group",
    [rankedAt(1, 0.4), rankedAt(2, 0.2)],
    {
      listEnd: "belowFloor",
      bestWeightedAvailability: 0.4,
      weightedAvailabilityFloor: 0.2,
      nextWeightedAvailability: 0.1,
    },
    `The next option drops to 10% weighted, under half of the best. ${RANKING_OTHER_TIMES} No time suits even half of the weighted group; these are the closest.`,
  ],
  [
    "a lone window under half of the group",
    [rankedAt(1, 0.4)],
    { listEnd: "noMoreWindows", bestWeightedAvailability: 0.4 },
    "Every other upcoming time overlaps this one or scores 0% weighted. No time suits even half of the weighted group; this is the closest.",
  ],
])(
  "the ranked list says why it ends where it does: %s",
  async (_case, recommendations, basis, reason) => {
    const { rail, intro } = await renderRanking(recommendations, basis);
    expect(intro).toHaveTextContent(
      `${RANKING_RULE} ${RANKING_SHARES} ${reason} ${RANKING_POINTER}`,
      { normalizeWhitespace: true },
    );
    expect(
      within(rail).getAllByRole("button", { name: /choose this time/i }),
    ).toHaveLength(recommendations.length);
    expect(rail.querySelector("summary")).toHaveTextContent(
      `${recommendations.length} recommended · best Tue 09:00–10:00`,
    );
  },
);

test("a full ranked list reports how many more windows qualified", async () => {
  const recommendations = Array.from({ length: 10 }, (_, index) =>
    rankedAt(index + 1, 1),
  );
  const { rail, intro } = await renderRanking(recommendations, {
    listEnd: "limit",
    qualifyingWindowTotal: 12,
    bestWeightedAvailability: 1,
  });
  expect(rail.querySelector("summary")).toHaveTextContent(
    "10 of 12 recommended · best Tue 09:00–10:00",
  );
  expect(intro).toHaveTextContent(
    `Showing the top 10 of 12. ${RANKING_OTHER_TIMES}`,
  );
  expect(rail.querySelectorAll(".ranked-chip")).toHaveLength(10);
});

test("the ranked list never slices what the API listed", async () => {
  // Older clients cut at ten; the API now decides the length.
  const recommendations = Array.from({ length: 12 }, (_, index) =>
    rankedAt(index + 1, 1),
  );
  const { rail } = await renderRanking(recommendations, {
    listEnd: "noMoreWindows",
    qualifyingWindowTotal: 12,
    bestWeightedAvailability: 1,
  });
  expect(rail.querySelectorAll(".ranked-chip")).toHaveLength(12);
  expect(rail.querySelector("summary")).toHaveTextContent(
    "12 recommended · best Tue 09:00–10:00",
  );
});

test("a listed window never reads 0%", async () => {
  const { rail } = await renderRanking([rankedAt(1, 0.004)], {
    listEnd: "noMoreWindows",
    bestWeightedAvailability: 0.004,
  });
  const chip = rail.querySelector(".ranked-chip");
  expect(chip.querySelector(".ranked-chip__share")).toHaveTextContent(
    "<1% weighted",
  );
  expect(chip).toHaveAccessibleName(/<1% weighted ?, <1% unweighted/);
  expect(rail.querySelector(".ranked-chips__detail")).toHaveTextContent(
    "<1% weighted · <1% unweighted",
  );
});
