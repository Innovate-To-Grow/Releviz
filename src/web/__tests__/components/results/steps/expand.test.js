/**
 * @jest-environment jsdom
 */

import "@/__tests__/components/results/support/api-mocks";

import "@testing-library/jest-dom";

import { resultsAreCurrent } from "@/__tests__/components/results/support/freshness";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { FinalizeScalePanel } from "@/components/schedule/OrganizerScalePanels";
import { updateEvent } from "@/lib/api/events";
import {
  resetPanel,
  baseEvent,
  getToken,
  recommendation,
} from "@/__tests__/components/results/support/panel";
import {
  renderFinalize,
  calendarSelection,
} from "@/__tests__/components/results/fixtures/selection";
import {
  blockedWeeklyEvent,
  weeklyEvent,
} from "@/__tests__/components/results/fixtures/weekly";
import { renderTimeTable } from "@/__tests__/components/results/fixtures/time-table";
import {
  blockedTimesDetails,
  openBlockedTimes,
  paintCell,
  saveButton,
  paintBar,
} from "@/__tests__/components/results/fixtures/blocked-times";

beforeEach(resetPanel);

test("finalize stays collapsed until a pick opens it and sums up its state", async () => {
  const step = () => document.getElementById("organizer-finalize");
  const summary = () => step().querySelector("summary");
  const { rerender } = renderFinalize(null);
  expect(step()).not.toHaveAttribute("open");
  expect(summary()).toHaveTextContent("No time selected yet");
  expect(summary()).toContainElement(
    screen.getByRole("heading", { level: 4, name: "Finalize" }),
  );

  // A pick opens the step and names the time in the summary.
  rerender(
    <FinalizeScalePanel
      event={baseEvent}
      setEvent={jest.fn()}
      getToken={getToken}
      selection={calendarSelection}
    />,
  );
  expect(step()).toHaveAttribute("open");
  expect(summary()).toHaveTextContent(/Selected · .*9:00/);
  expect(screen.getByText("Custom window")).toBeInTheDocument();

  // The organizer can close it; the next pick opens it again.
  await userEvent.click(summary());
  expect(step()).not.toHaveAttribute("open");
  rerender(
    <FinalizeScalePanel
      event={baseEvent}
      setEvent={jest.fn()}
      getToken={getToken}
      selection={{ ...calendarSelection }}
    />,
  );
  expect(step()).toHaveAttribute("open");

  // Clearing the pick leaves the step as it is.
  rerender(
    <FinalizeScalePanel
      event={baseEvent}
      setEvent={jest.fn()}
      getToken={getToken}
      selection={null}
    />,
  );
  expect(step()).toHaveAttribute("open");
  expect(summary()).toHaveTextContent("No time selected yet");
  expect(step()).toHaveTextContent("Pick a time on the calendar.");

  // The summary counts the recommendations, and the empty state says what
  // the Time Table hands it to say.
  rerender(
    <FinalizeScalePanel
      event={baseEvent}
      setEvent={jest.fn()}
      getToken={getToken}
      selection={null}
      recommendedCount={3}
      emptyPrompt="Pick one of three."
      picker={<p>Pickers</p>}
    />,
  );
  expect(summary()).toHaveTextContent("No time selected yet · 3 recommended");
  expect(step()).toHaveTextContent("Pickers");
  expect(step()).toHaveTextContent("Pick one of three.");

  // A confirmed meeting is summed up too, collapsed on a fresh mount.
  const finalized = {
    ...baseEvent,
    status: "finalized",
    finalMeeting: { ...recommendation, location: "", active: true },
  };
  rerender(
    <FinalizeScalePanel
      event={finalized}
      setEvent={jest.fn()}
      getToken={getToken}
      selection={null}
    />,
  );
  expect(summary()).toHaveTextContent(/Finalized · .*9:00/);
  expect(
    screen.getByRole("button", { name: "Download calendar (.ics)" }),
  ).toBeInTheDocument();
});

test("the blocked-times step sits first under the calendar and saves through the workspace", async () => {
  const onEventSaved = jest.fn();
  updateEvent.mockResolvedValue({
    event: blockedWeeklyEvent({ "weekday:1": [0] }, { version: 5 }),
    responsesReset: 0,
  });
  renderTimeTable(weeklyEvent, { onEventSaved });
  await resultsAreCurrent();

  const stack = document.querySelector(".time-table__sections");
  expect(Array.from(stack.children).map((step) => step.id)).toEqual([
    "organizer-blocked-times",
    "organizer-finalize",
  ]);
  // The recommended times are inside Finalize, not a step of their own.
  expect(document.getElementById("organizer-finalize")).toContainElement(
    document.getElementById("organizer-recommended-times"),
  );
  expect(stack.previousElementSibling).toHaveClass("meeting-calendar");
  // One time table: the calendar is the only grid, before and after opening.
  expect(screen.getAllByRole("grid")).toHaveLength(1);
  expect(blockedTimesDetails()).not.toHaveAttribute("open");
  expect(blockedTimesDetails()).toHaveTextContent("0 slots blocked");
  await openBlockedTimes();
  expect(screen.getAllByRole("grid")).toHaveLength(1);

  paintCell(0);
  await userEvent.click(saveButton());
  await waitFor(() =>
    expect(updateEvent).toHaveBeenCalledWith(
      "SCALE1",
      { blockedSlots: { "weekday:1": [0] }, expectedVersion: 4 },
      "token",
    ),
  );
  await waitFor(() =>
    expect(onEventSaved).toHaveBeenCalledWith({
      event: expect.objectContaining({ version: 5 }),
      responsesReset: 0,
    }),
  );
  expect(
    within(paintBar()).getByText("Blocked times saved."),
  ).toBeInTheDocument();
});
