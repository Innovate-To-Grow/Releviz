/**
 * @jest-environment jsdom
 */

import "@/__tests__/components/results/support/api-mocks";

import "@testing-library/jest-dom";

import { resultsAreCurrent } from "@/__tests__/components/results/support/freshness";
import { waitFor } from "@testing-library/react";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ResultsSnapshotPanel } from "@/components/schedule/OrganizerScalePanels";
import { fetchEventResults } from "@/lib/api/events";
import {
  resetPanel,
  baseEvent,
  getToken,
} from "@/__tests__/components/results/support/panel";

beforeEach(resetPanel);

test("results support the legacy envelope and failed or empty snapshots", async () => {
  fetchEventResults
    .mockResolvedValueOnce({
      results: {
        revision: 5,
        generatedAt: "2026-09-01T08:00:00Z",
        recommendations: [
          {
            id: "legacy-1",
            channel: "virtual",
            startsAt: "2026-09-01T09:00:00Z",
            endsAt: "2026-09-01T10:00:00Z",
            weightedScore: 0.8,
            unweightedScore: 0.7,
          },
        ],
      },
    })
    .mockResolvedValueOnce({
      status: "failed",
      requestedRevision: 6,
      computedRevision: 5,
      results: { recommendations: [] },
    })
    .mockResolvedValueOnce({
      status: "failed",
      requestedRevision: 6,
      computedRevision: null,
      results: null,
    });
  const onChoose = jest.fn();
  const { rerender } = render(
    <ResultsSnapshotPanel
      event={baseEvent}
      getToken={getToken}
      invalidationKey={0}
      onChoose={onChoose}
    />,
  );
  await resultsAreCurrent(5);
  // A current snapshot needs no notice: the calendar and lists speak for it,
  // and the section only names its freshness for assistive tooling.
  expect(screen.queryByText(/Results are current/)).not.toBeInTheDocument();
  expect(document.querySelector(".alert")).not.toBeInTheDocument();
  // baseEvent has no slotGroups: the calendar falls back to its empty state
  // while the ranked list still lists the legacy recommendation.
  expect(
    screen.getByText("No schedule slots are configured."),
  ).toBeInTheDocument();
  expect(
    screen.queryByRole("grid", { name: /Meeting time calendar/ }),
  ).not.toBeInTheDocument();
  expect(
    screen.getByRole("heading", { level: 5, name: "Recommended times" }),
  ).toBeInTheDocument();
  await userEvent.click(
    screen.getByRole("button", { name: /choose this time/i }),
  );
  expect(onChoose).toHaveBeenCalledWith(
    expect.objectContaining({ id: "legacy-1" }),
  );

  rerender(
    <ResultsSnapshotPanel
      event={baseEvent}
      getToken={getToken}
      invalidationKey={1}
      onChoose={onChoose}
    />,
  );
  expect(await screen.findByRole("alert")).toHaveTextContent(
    "The results could not be calculated. It will be retried automatically; the last calculated results stay on screen.",
  );
  expect(
    screen.getByText("No valid meeting window is available yet."),
  ).toBeInTheDocument();

  // With nothing calculated yet there are no earlier results to promise.
  rerender(
    <ResultsSnapshotPanel
      event={baseEvent}
      getToken={getToken}
      invalidationKey={2}
      onChoose={onChoose}
    />,
  );
  await waitFor(() =>
    expect(screen.getByRole("alert")).toHaveTextContent(
      /^The results could not be calculated\. It will be retried automatically\.$/,
    ),
  );
});

test("results expose request failures", async () => {
  fetchEventResults.mockRejectedValueOnce(new Error("snapshot unavailable"));
  render(
    <ResultsSnapshotPanel
      event={baseEvent}
      getToken={getToken}
      invalidationKey={0}
      onChoose={jest.fn()}
    />,
  );
  expect(await screen.findByRole("alert")).toHaveTextContent(
    "snapshot unavailable",
  );
});
