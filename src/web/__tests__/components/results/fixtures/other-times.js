import { within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { ResultsSnapshotPanel } from "@/components/schedule/OrganizerScalePanels";
import { fetchEventResults } from "@/lib/api/events";
import {
  datedRanked,
  datedRunnerUp,
} from "@/__tests__/components/results/fixtures/dates";

export function mockDatedSnapshot() {
  fetchEventResults.mockResolvedValue({
    status: "fresh",
    requestedRevision: 7,
    computedRevision: 7,
    results: {
      countedResponseTotal: 3,
      channels: {
        inperson: {
          weighted: [0.5, 0.9, 0.9, 0.4],
          unweighted: [0.4, 0.8, 0.8, 0.3],
        },
      },
      recommendations: [datedRanked, datedRunnerUp],
    },
  });
}

// Opens Finalize (if needed) and then its Other times list.

export async function openOtherTimes() {
  const finalize = document.getElementById("organizer-finalize");
  if (!finalize.open)
    await userEvent.click(finalize.querySelector(":scope > summary"));
  const other = document.getElementById("organizer-other-times");
  if (!other.open)
    await userEvent.click(other.querySelector(":scope > summary"));
  return other;
}

// Keeps the pick like the workspace does, so chips can show it pressed.

export function PickingTimeTable({ onSelect, panelRef, ...props }) {
  const [selection, setSelection] = useState(null);
  return (
    <ResultsSnapshotPanel
      ref={panelRef}
      {...props}
      selection={selection}
      onSelect={(picked) => {
        onSelect?.(picked);
        setSelection(picked);
      }}
    />
  );
}

export const otherChips = (other) =>
  within(other.querySelector(".ranked-chips")).getAllByRole("button");

export const textsOf = (elements) =>
  elements.map((element) => element.textContent.trim());
