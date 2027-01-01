/**
 * @jest-environment jsdom
 */

import "@/__tests__/components/results/support/api-mocks";

import "@testing-library/jest-dom";

import { resultsAreCurrent } from "@/__tests__/components/results/support/freshness";
import { act, render, screen } from "@testing-library/react";
import { createRef } from "react";
import { ResultsSnapshotPanel } from "@/components/schedule/OrganizerScalePanels";
import { fetchEventResults } from "@/lib/api/events";
import {
  resetPanel,
  baseEvent,
  getToken,
} from "@/__tests__/components/results/support/panel";

beforeEach(resetPanel);

test("results hand the workspace their freshness and reload silently for it", async () => {
  fetchEventResults.mockResolvedValue({
    status: "fresh",
    requestedRevision: 7,
    computedRevision: 7,
    generatedAt: "2026-08-19T12:00:00Z",
    results: { recommendations: [] },
  });
  const panel = createRef();
  render(
    <ResultsSnapshotPanel
      ref={panel}
      event={baseEvent}
      setEvent={jest.fn()}
      getToken={getToken}
      onChoose={jest.fn()}
      onSelect={jest.fn()}
    />,
  );
  // Nothing to compare against before the first load lands.
  expect(panel.current.activity()).toBeNull();
  await resultsAreCurrent(7);
  expect(panel.current.activity()).toEqual({
    status: "fresh",
    requestedRevision: 7,
    computedRevision: 7,
    generatedAt: "2026-08-19T12:00:00Z",
  });
  // Named once in the collapsed summary and once in the empty state.
  expect(screen.getAllByText("No recommendation yet")).toHaveLength(2);

  // A silent reload never flips the empty state into "calculating" while it
  // is in flight; it just swaps the snapshot in when it lands.
  let release;
  fetchEventResults.mockImplementationOnce(
    () =>
      new Promise((resolve) => {
        release = resolve;
      }),
  );
  let silent;
  act(() => {
    silent = panel.current.refresh("token", { silent: true });
  });
  expect(screen.getAllByText("No recommendation yet")).toHaveLength(2);
  expect(
    screen.queryByText("Calculating recommendations"),
  ).not.toBeInTheDocument();
  await act(async () => {
    release({
      status: "refreshing",
      requestedRevision: 8,
      computedRevision: 7,
      generatedAt: "2026-08-19T12:00:00Z",
      results: { recommendations: [] },
    });
    await silent;
  });
  expect(screen.getByText(/Results are updating/)).toBeInTheDocument();
  // The section names the state and the revision it is showing.
  const section = document.querySelector("[data-results-status]");
  expect(section).toHaveAttribute("data-results-status", "refreshing");
  expect(section).toHaveAttribute("data-results-revision", "7");
  expect(panel.current.activity()).toEqual({
    status: "refreshing",
    requestedRevision: 8,
    computedRevision: 7,
    generatedAt: "2026-08-19T12:00:00Z",
  });

  // A silent failure is reported to the caller, not shown in the panel, and
  // the snapshot on screen is kept.
  fetchEventResults.mockRejectedValueOnce(new Error("offline"));
  await act(async () => {
    await expect(
      panel.current.refresh("token", { silent: true }),
    ).rejects.toThrow("offline");
  });
  expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  expect(screen.getByText(/Results are updating/)).toBeInTheDocument();

  // A legacy envelope without freshness fields reports nulls for them.
  fetchEventResults.mockResolvedValueOnce({ results: { recommendations: [] } });
  await act(async () => {
    await panel.current.refresh("token", { silent: true });
  });
  expect(panel.current.activity()).toEqual({
    status: "fresh",
    requestedRevision: null,
    computedRevision: null,
    generatedAt: null,
  });
  expect(section).toHaveAttribute("data-results-status", "fresh");
  expect(section).not.toHaveAttribute("data-results-revision");
});
