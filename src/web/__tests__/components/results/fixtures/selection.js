import { render } from "@testing-library/react";
import { FinalizeScalePanel } from "@/components/schedule/OrganizerScalePanels";
import {
  baseEvent,
  getToken,
} from "@/__tests__/components/results/support/panel";

export const calendarSelection = {
  channel: "inperson",
  startsAt: "2026-09-01T09:00:00Z",
  endsAt: "2026-09-01T10:00:00Z",
  slotIndices: [0, 1],
  groupKey: "date:2026-09-01",
  label: "2026-09-01 09:00–10:00",
  dateLabel: "",
  source: "calendar",
  recommendation: null,
  rescheduled: false,
  metrics: { exact: false, weighted: 0.75, unweighted: 0.7 },
};

export function renderFinalize(selection) {
  return render(
    <FinalizeScalePanel
      event={baseEvent}
      setEvent={jest.fn()}
      getToken={getToken}
      selection={selection}
    />,
  );
}
