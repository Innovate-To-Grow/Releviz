import { resultsAreCurrent } from "@/__tests__/components/results/support/freshness";
import { render } from "@testing-library/react";
import { ResultsSnapshotPanel } from "@/components/schedule/OrganizerScalePanels";
import { fetchEventResults } from "@/lib/api/events";
import {
  recommendation,
  baseEvent,
  getToken,
} from "@/__tests__/components/results/support/panel";

// A ranked window as the current API lists it, `rank` hours after 09:00 on
// 1 September 2026 (virtual, like `recommendation`).

export function rankedAt(rank, weightedAvailability = 0.8) {
  const hour = String(8 + rank).padStart(2, "0");
  const next = String(9 + rank).padStart(2, "0");
  return {
    ...recommendation,
    rank,
    label: `Tue ${hour}:00–${next}:00`,
    startsAt: `2026-09-01T${hour}:00:00Z`,
    endsAt: `2026-09-01T${next}:00:00Z`,
    weightedAvailability,
    unweightedAvailability: weightedAvailability,
    fullyAvailableParticipantTotal: 2,
  };
}

function mockRanking(recommendations, basis) {
  fetchEventResults.mockResolvedValue({
    status: "fresh",
    requestedRevision: 2,
    computedRevision: 2,
    results: {
      recommendations,
      recommendationBasis: { ruleVersion: 2, status: "ready", ...basis },
    },
  });
}

export async function renderRanking(recommendations, basis) {
  mockRanking(recommendations, basis);
  const view = render(
    <ResultsSnapshotPanel
      event={baseEvent}
      setEvent={jest.fn()}
      getToken={getToken}
      onChoose={jest.fn()}
      onSelect={jest.fn()}
    />,
  );
  await resultsAreCurrent(2);
  const rail = document.querySelector("details.organizer-recommended-times");
  return { ...view, rail, intro: rail.querySelector(".ranked-chips__intro") };
}

export const RANKING_RULE =
  "We recommend times someone can attend for the whole 60 minutes, at least half as available as the best, never overlapping in the same format.";

export const RANKING_POINTER =
  "Point at one to find it on the calendar; click one to select it.";

// Two disjoint hour-long recommended times on `datedEvent`, ranked by the
// current rule; `order` lists them best first.

export function reRankedSnapshot(order) {
  const byStart = {
    "09:00": {
      channel: "inperson",
      groupKey: "date:2026-08-20",
      slotIndices: [0, 1],
      suggestedStartsAt: "2026-08-20T09:00:00Z",
      suggestedEndsAt: "2026-08-20T10:00:00Z",
      label: "Thu 09:00–10:00",
      fullyAvailableParticipantTotal: 2,
    },
    "10:00": {
      channel: "inperson",
      groupKey: "date:2026-08-20",
      slotIndices: [2, 3],
      suggestedStartsAt: "2026-08-20T10:00:00Z",
      suggestedEndsAt: "2026-08-20T11:00:00Z",
      label: "Thu 10:00–11:00",
      fullyAvailableParticipantTotal: 2,
    },
  };
  return {
    status: "fresh",
    requestedRevision: 7,
    computedRevision: 7,
    results: {
      countedResponseTotal: 3,
      channels: {
        inperson: {
          weighted: [0.9, 0.9, 0.8, 0.8],
          unweighted: [0.9, 0.9, 0.8, 0.8],
        },
      },
      recommendations: order.map((start, index) => ({
        ...byStart[start],
        rank: index + 1,
        weightedAvailability: index === 0 ? 0.9 : 0.8,
        unweightedAvailability: index === 0 ? 0.9 : 0.8,
      })),
      recommendationBasis: {
        ruleVersion: 2,
        status: "ready",
        listEnd: "noMoreWindows",
        bestWeightedAvailability: 0.9,
      },
    },
  };
}

export const RANKING_SHARES =
  "Shares count each person for the whole 60 minutes, so they can be lower than the calendar's per-slot shading.";
export const RANKING_OTHER_TIMES = "Other times below lists every open time.";
