/**
 * @jest-environment jsdom
 */

import "@/__tests__/components/results/support/api-mocks";

import "@testing-library/jest-dom";

import { render, waitFor } from "@testing-library/react";
import { ResultsSnapshotPanel } from "@/components/schedule/OrganizerScalePanels";
import { fetchEventResults } from "@/lib/api/events";
import {
  resetPanel,
  baseEvent,
  getToken,
} from "@/__tests__/components/results/support/panel";

beforeEach(resetPanel);

test("the ranked list explains an empty or still-computing snapshot", async () => {
  fetchEventResults.mockResolvedValueOnce({
    status: "refreshing",
    requestedRevision: 3,
    computedRevision: 2,
    results: null,
  });
  const { unmount } = render(
    <ResultsSnapshotPanel
      event={baseEvent}
      setEvent={jest.fn()}
      getToken={getToken}
      onChoose={jest.fn()}
      onSelect={jest.fn()}
    />,
  );
  const rail = document.querySelector("details.organizer-recommended-times");
  await waitFor(() =>
    expect(rail).toHaveTextContent("Calculating recommendations"),
  );
  unmount();

  fetchEventResults.mockResolvedValueOnce({
    status: "fresh",
    requestedRevision: 3,
    computedRevision: 3,
    results: { recommendations: [] },
  });
  render(
    <ResultsSnapshotPanel
      event={baseEvent}
      setEvent={jest.fn()}
      getToken={getToken}
      onChoose={jest.fn()}
      onSelect={jest.fn()}
    />,
  );
  await waitFor(() =>
    expect(
      document.querySelector("details.organizer-recommended-times"),
    ).toHaveTextContent("No recommendation yet"),
  );
});
