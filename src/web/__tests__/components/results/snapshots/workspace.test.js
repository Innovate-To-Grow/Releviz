/**
 * @jest-environment jsdom
 */

import "@/__tests__/components/results/support/api-mocks";

import "@testing-library/jest-dom";

import { act, render, screen, waitFor } from "@testing-library/react";
import { createRef } from "react";
import { ResultsSnapshotPanel } from "@/components/schedule/OrganizerScalePanels";
import { fetchEventResults } from "@/lib/api/events";
import {
  resetPanel,
  recommendation,
  baseEvent,
  getToken,
} from "@/__tests__/components/results/support/panel";

beforeEach(resetPanel);

test("results refresh through the workspace handle and show a finalized event's time zone fallback", async () => {
  fetchEventResults.mockResolvedValue({
    results: {
      status: "ready",
      recommendations: [recommendation],
      revision: 2,
      generatedAt: "2026-08-19T12:00:00Z",
    },
    revision: 2,
  });
  const panel = createRef();
  render(
    <ResultsSnapshotPanel
      ref={panel}
      event={{ ...baseEvent, timezone: "Not/AZone" }}
      setEvent={jest.fn()}
      getToken={getToken}
      onChoose={jest.fn()}
      onSelect={jest.fn()}
    />,
  );
  await waitFor(() => expect(fetchEventResults).toHaveBeenCalledTimes(1));
  // The ranked window still renders its times through the browser zone.
  expect(
    await screen.findByRole("button", { name: /choose this time/i }),
  ).toBeInTheDocument();
  expect(document.querySelector(".ranked-chips__detail")).toHaveTextContent(
    /\d{1,2}\/\d{1,2}\/2026.* – .*2026/,
  );
  // No refresh button of its own: the workspace header drives refreshes.
  expect(
    screen.queryByRole("button", { name: /refresh/i }),
  ).not.toBeInTheDocument();
  await act(async () => {
    await panel.current.refresh("token");
  });
  expect(fetchEventResults).toHaveBeenCalledTimes(2);
});
