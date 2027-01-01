/**
 * @jest-environment jsdom
 */

import "@/__tests__/components/results/support/api-mocks";

import "@testing-library/jest-dom";

import { resultsAreCurrent } from "@/__tests__/components/results/support/freshness";
import { render, screen } from "@testing-library/react";
import { ResultsSnapshotPanel } from "@/components/schedule/OrganizerScalePanels";
import { fetchEventResults } from "@/lib/api/events";
import {
  resetPanel,
  getToken,
} from "@/__tests__/components/results/support/panel";
import { weeklyEvent } from "@/__tests__/components/results/fixtures/weekly";

beforeEach(resetPanel);

test("results note blocked slots only when the snapshot lists them", async () => {
  fetchEventResults
    .mockResolvedValueOnce({
      status: "fresh",
      requestedRevision: 7,
      computedRevision: 7,
      results: { recommendations: [], blockedSlotIndices: [3, 4] },
    })
    .mockResolvedValueOnce({
      status: "fresh",
      requestedRevision: 8,
      computedRevision: 8,
      results: { recommendations: [] },
    })
    .mockResolvedValueOnce({
      status: "fresh",
      requestedRevision: 9,
      computedRevision: 9,
      results: { recommendations: [], blockedSlotIndices: "3,4" },
    });
  const panelProps = {
    event: weeklyEvent,
    getToken,
    onChoose: jest.fn(),
    onSelect: jest.fn(),
  };
  const { rerender } = render(
    <ResultsSnapshotPanel {...panelProps} invalidationKey={0} />,
  );
  expect(
    await screen.findByText("2 blocked slots are excluded from these results."),
  ).toBeInTheDocument();

  // A snapshot computed before blocking shipped simply has no note.
  rerender(<ResultsSnapshotPanel {...panelProps} invalidationKey={1} />);
  await resultsAreCurrent(8);
  expect(
    screen.queryByText(/blocked slots are excluded/),
  ).not.toBeInTheDocument();

  rerender(<ResultsSnapshotPanel {...panelProps} invalidationKey={2} />);
  await resultsAreCurrent(9);
  expect(
    screen.queryByText(/blocked slots are excluded/),
  ).not.toBeInTheDocument();
});
