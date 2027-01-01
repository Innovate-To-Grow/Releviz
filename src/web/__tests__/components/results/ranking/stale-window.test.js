/**
 * @jest-environment jsdom
 */

import "@/__tests__/components/results/support/api-mocks";

import "@testing-library/jest-dom";

import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ResultsSnapshotPanel } from "@/components/schedule/OrganizerScalePanels";
import { fetchEventResults } from "@/lib/api/events";
import {
  formatWeekLabel,
  localDateOf,
  selectionFromRecommendation,
  weekStartOf,
} from "@/lib/meetingWindows";
import {
  resetPanel,
  getToken,
} from "@/__tests__/components/results/support/panel";
import { weeklyEvent } from "@/__tests__/components/results/fixtures/weekly";

beforeEach(resetPanel);

test("choosing a stale ranked window reveals its next occurrence and keeps it marked as selected", async () => {
  // Suggested long ago: the snapshot outlived its suggested Monday.
  const stale = {
    rank: 1,
    channel: "inperson",
    slotIndices: [0, 1],
    groupKey: "weekday:1",
    weekday: 1,
    localStart: "09:00",
    localEnd: "10:00",
    startDayOffset: 0,
    endDayOffset: 0,
    suggestedStartsAt: "2020-01-06T09:00:00Z",
    suggestedEndsAt: "2020-01-06T10:00:00Z",
    label: "Mon 09:00–10:00",
    weightedAvailability: 0.8,
    unweightedAvailability: 0.7,
    fullyAvailableParticipantTotal: 5,
  };
  fetchEventResults.mockResolvedValue({
    results: {
      revision: 7,
      generatedAt: "2020-01-05T00:00:00Z",
      countedResponseTotal: 5,
      channels: {
        inperson: {
          weighted: [0.8, 0.8, 0.5, 0.4, 0.3, 0.2, 0.1, 0.1],
          unweighted: [0.7, 0.7, 0.4, 0.3, 0.2, 0.1, 0.1, 0.1],
        },
      },
      recommendations: [stale],
    },
  });
  const onChoose = jest.fn();
  const panelProps = {
    event: weeklyEvent,
    getToken,
    invalidationKey: 0,
    onChoose,
    onSelect: jest.fn(),
  };
  const { rerender } = render(
    <ResultsSnapshotPanel {...panelProps} selection={null} />,
  );
  const choose = await screen.findByRole("button", {
    name: /choose this time/i,
  });
  expect(choose).toHaveAttribute("aria-pressed", "false");

  await userEvent.click(choose);
  expect(onChoose).toHaveBeenCalledWith(stale);

  // The workspace turns the raw recommendation into a selection; the same
  // call here yields the next Monday 09:00, never the 2020 instant.
  const selection = selectionFromRecommendation(stale, weeklyEvent, {
    now: Date.now(),
  });
  expect(selection.rescheduled).toBe(true);
  expect(Date.parse(selection.startsAt)).toBeGreaterThanOrEqual(
    Date.now() - 60_000,
  );
  expect(Date.parse(selection.startsAt) - Date.now()).toBeLessThanOrEqual(
    8 * 24 * 60 * 60 * 1000,
  );
  // The calendar moved to that occurrence's week, not to January 2020.
  const week = weekStartOf(localDateOf(selection.startsAt, "UTC"));
  expect(
    screen.getByRole("grid", { name: /^Meeting time calendar/ }),
  ).toHaveAccessibleName(`Meeting time calendar, ${formatWeekLabel(week)}`);

  rerender(<ResultsSnapshotPanel {...panelProps} selection={selection} />);
  expect(
    screen.getByRole("button", { name: /selected time/i }),
  ).toHaveAttribute("aria-pressed", "true");
  expect(
    document.querySelector(".meeting-calendar__block--selected"),
  ).not.toBeNull();
  expect(document.querySelector('[data-cell-idx="0"]')).toHaveAttribute(
    "aria-selected",
    "true",
  );
});
