/**
 * @jest-environment jsdom
 */

import "@/__tests__/components/results/support/api-mocks";

import "@testing-library/jest-dom";

import { resultsAreCurrent } from "@/__tests__/components/results/support/freshness";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ResultsSnapshotPanel } from "@/components/schedule/OrganizerScalePanels";
import { resetPanel } from "@/__tests__/components/results/support/panel";
import {
  DATED_NOW,
  datedEvent,
} from "@/__tests__/components/results/fixtures/dates";
import {
  mockDatedSnapshot,
  openOtherTimes,
  otherChips,
} from "@/__tests__/components/results/fixtures/other-times";
import {
  timeTableProps,
  mockEmptySnapshot,
} from "@/__tests__/components/results/fixtures/time-table";
import { blockedWeeklyEvent } from "@/__tests__/components/results/fixtures/weekly";

beforeEach(resetPanel);

test("Other times follows the calendar's format and explains when nothing can start", async () => {
  const nowSpy = jest.spyOn(Date, "now").mockReturnValue(DATED_NOW);
  try {
    mockDatedSnapshot();
    const { unmount } = render(
      <ResultsSnapshotPanel
        {...timeTableProps({ ...datedEvent, mode: "mixed" })}
      />,
    );
    await resultsAreCurrent(7);
    let other = await openOtherTimes();
    const format = within(other).getByRole("group", { name: "Format" });
    expect(
      within(format).getByRole("button", { name: "In person" }),
    ).toHaveAttribute("aria-pressed", "true");
    await userEvent.click(
      within(format).getByRole("button", { name: "Virtual" }),
    );
    const channels = screen.getByRole("group", { name: "Meeting channel" });
    expect(
      within(channels).getByRole("button", { name: "Virtual" }),
    ).toHaveAttribute("aria-pressed", "true");
    expect(
      within(format).getByRole("button", { name: "Virtual" }),
    ).toHaveAttribute("aria-pressed", "true");
    // No virtual results: the chips carry no share.
    expect(other.querySelectorAll(".ranked-chip__share")).toHaveLength(0);
    expect(otherChips(other)).toHaveLength(3);
    unmount();

    // The dates have passed.
    nowSpy.mockReturnValue(Date.parse("2026-09-01T00:00:00Z"));
    mockDatedSnapshot();
    const passed = render(
      <ResultsSnapshotPanel {...timeTableProps(datedEvent)} />,
    );
    await resultsAreCurrent(7);
    other = document.getElementById("organizer-other-times");
    expect(other.querySelector("summary")).toHaveTextContent(
      "No upcoming open time",
    );
    other = await openOtherTimes();
    expect(other).toHaveTextContent("No upcoming 60-minute time can start.");
    expect(within(other).queryByRole("button")).toBeNull();
    expect(document.getElementById("organizer-finalize")).toHaveTextContent(
      "No upcoming time can start. Edit the event's schedule or unblock times to add one.",
    );
    passed.unmount();

    // A weekly event with every slot blocked.
    mockEmptySnapshot();
    const weekly = render(
      <ResultsSnapshotPanel
        {...timeTableProps(
          blockedWeeklyEvent({
            "weekday:1": [0, 1, 2, 3],
            "weekday:3": [0, 1, 2, 3],
          }),
        )}
      />,
    );
    await resultsAreCurrent();
    // Closed, the list renders nothing but its (empty) status line: no
    // controls and no stale "nothing can start" note.
    other = document.getElementById("organizer-other-times");
    const closedContent = other.querySelector(".time-table__section-content");
    expect(closedContent.textContent).toBe("");
    expect(closedContent.querySelectorAll("button")).toHaveLength(0);
    expect(other.querySelector("summary")).toHaveTextContent(
      "No open time in the next 4 weeks",
    );
    other = await openOtherTimes();
    expect(other).toHaveTextContent(
      "No 60-minute time can start in the next 4 weeks.",
    );
    weekly.unmount();

    // A duration that does not fit the slots.
    mockEmptySnapshot();
    render(
      <ResultsSnapshotPanel
        {...timeTableProps({ ...datedEvent, meetingDurationMinutes: 45 })}
      />,
    );
    await resultsAreCurrent();
    other = document.getElementById("organizer-other-times");
    expect(other.querySelector("summary")).toHaveTextContent(
      "The meeting length does not fit the slots",
    );
    other = await openOtherTimes();
    expect(other).toHaveTextContent(
      "The meeting length does not divide into the slot length",
    );
    expect(document.getElementById("organizer-finalize")).toHaveTextContent(
      "No time can be picked until the meeting length divides into the slot length. Edit the event to fix it.",
    );
  } finally {
    nowSpy.mockRestore();
  }
});
