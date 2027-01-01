import { render } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import {
  OverviewPanel,
  ResultsSnapshotPanel,
} from "@/components/schedule/OrganizerScalePanels";
import { fetchEventResults } from "@/lib/api/events";
import { getToken } from "@/__tests__/components/results/support/panel";

// Renders the Time Table around `event` with a current, empty snapshot: the
// calendar (the paint surface once the Blocked times step is open) and the
// three steps under it.

export function timeTableProps(event, overrides = {}) {
  return {
    event,
    setEvent: jest.fn(),
    getToken,
    invalidationKey: 0,
    onChoose: jest.fn(),
    onSelect: jest.fn(),
    ...overrides,
  };
}

export function mockEmptySnapshot() {
  fetchEventResults.mockResolvedValue({
    status: "fresh",
    requestedRevision: 1,
    computedRevision: 1,
    results: { channels: {}, recommendations: [] },
  });
}

export function renderTimeTable(event, overrides = {}) {
  mockEmptySnapshot();
  const props = timeTableProps(event, overrides);
  return { props, ...render(<ResultsSnapshotPanel {...props} />) };
}

// Stores saved events like the workspace does, so a save, a conflict reload
// or an inline event edit re-renders the Overview and the Time Table with
// the newer event.

function StatefulTimeTable({ initialEvent, onEventSaved }) {
  const [event, setEvent] = useState(initialEvent);
  const handleSaved = async (result) => {
    onEventSaved?.(result);
    if (result?.event) setEvent(result.event);
  };
  return (
    <>
      <OverviewPanel event={event} onEventSaved={handleSaved} />
      <ResultsSnapshotPanel
        {...timeTableProps(event, { setEvent, onEventSaved: handleSaved })}
      />
    </>
  );
}

export function renderStatefulTimeTable(initialEvent, onEventSaved) {
  mockEmptySnapshot();
  return render(
    <StatefulTimeTable
      initialEvent={initialEvent}
      onEventSaved={onEventSaved}
    />,
  );
}

// The recommended times sit inside the Finalize step: open Finalize first
// when it is closed, then toggle the list through its own summary.

export async function toggleRecommendedTimes() {
  const finalize = document.getElementById("organizer-finalize");
  if (!finalize.open)
    await userEvent.click(finalize.querySelector(":scope > summary"));
  await userEvent.click(
    document.querySelector("#organizer-recommended-times > summary"),
  );
}
