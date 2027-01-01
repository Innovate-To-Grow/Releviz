/**
 * @jest-environment jsdom
 */

import "@/__tests__/components/results/support/api-mocks";

import "@testing-library/jest-dom";

import { render, screen, waitFor } from "@testing-library/react";
import { ResultsSnapshotPanel } from "@/components/schedule/OrganizerScalePanels";
import { fetchEventResults } from "@/lib/api/events";
import {
  resetPanel,
  baseEvent,
  getToken,
} from "@/__tests__/components/results/support/panel";
import {
  withFakeTimers,
  tick,
} from "@/__tests__/components/results/support/timers";

beforeEach(resetPanel);

test(
  "results leave a computing snapshot to the pushed digest",
  withFakeTimers(async () => {
    fetchEventResults.mockResolvedValue({
      status: "refreshing",
      requestedRevision: 8,
      computedRevision: 7,
      generatedAt: "2026-08-19T12:00:00Z",
      results: { recommendations: [] },
    });
    const panel = (pushed) => (
      <ResultsSnapshotPanel
        event={baseEvent}
        setEvent={jest.fn()}
        getToken={getToken}
        onChoose={jest.fn()}
        onSelect={jest.fn()}
        pushed={pushed}
      />
    );
    const { rerender } = render(panel(true));
    await screen.findByText(/Showing the last calculated results meanwhile/);
    expect(fetchEventResults).toHaveBeenCalledTimes(1);
    // With the server pushing changes, the workspace's digest pass reloads
    // the snapshot the moment it is published, so the panel does not poll
    // for it.
    await tick(2000);
    await tick(2000);
    expect(fetchEventResults).toHaveBeenCalledTimes(1);
    // Without the push it polls every couple of seconds again.
    rerender(panel(false));
    await tick(2000);
    await waitFor(() => expect(fetchEventResults).toHaveBeenCalledTimes(2));
  }),
);

test(
  "results whose load failed keep polling while pushed until one succeeds",
  withFakeTimers(async () => {
    fetchEventResults.mockRejectedValueOnce(new Error("snapshot unavailable"));
    fetchEventResults.mockResolvedValue({
      status: "refreshing",
      requestedRevision: 8,
      computedRevision: 7,
      generatedAt: "2026-08-19T12:00:00Z",
      results: { recommendations: [] },
    });
    render(
      <ResultsSnapshotPanel
        event={baseEvent}
        setEvent={jest.fn()}
        getToken={getToken}
        onChoose={jest.fn()}
        onSelect={jest.fn()}
        pushed
      />,
    );
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "snapshot unavailable",
    );
    expect(fetchEventResults).toHaveBeenCalledTimes(1);
    // The workspace's digest pass has no snapshot here to compare against,
    // so the panel tries again on its own ...
    await tick(2000);
    await waitFor(() => expect(fetchEventResults).toHaveBeenCalledTimes(2));
    await screen.findByText(/Showing the last calculated results meanwhile/);
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    // ... and once a load succeeds, it leaves the snapshot to the push.
    await tick(2000);
    await tick(2000);
    expect(fetchEventResults).toHaveBeenCalledTimes(2);
  }),
);
