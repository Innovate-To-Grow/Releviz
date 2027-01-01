/**
 * @jest-environment jsdom
 */

import "@testing-library/jest-dom";

import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { selectionFromRecommendation } from "@/lib/meetingWindows";
import {
  resetCalendar,
  renderCalendar,
  cell,
  tabbableCells,
} from "@/__tests__/components/calendar/support/calendar";
import {
  recommendation,
  weeklyEvent,
  NOW,
} from "@/__tests__/components/calendar/support/calendar-events";

describe("MeetingCalendar", () => {
  beforeEach(resetCalendar);

  test("pickLock turns picking off and leaves the confirmed meeting alone", async () => {
    const lock =
      "The meeting is finalized. Reactivate the event to pick a different time.";
    // The pick is the meeting that was confirmed: same window, same week.
    const selection = selectionFromRecommendation(recommendation, weeklyEvent, {
      now: NOW,
    });
    const { onSelect } = renderCalendar({
      event: {
        ...weeklyEvent,
        status: "finalized",
        finalMeeting: {
          startsAt: "2026-09-14T09:30:00Z",
          endsAt: "2026-09-14T10:30:00Z",
          channel: "inperson",
        },
      },
      selection,
      pickLock: lock,
      previewWindow: {
        startsAt: "2026-09-16T09:00:00Z",
        slotIndices: [4, 5],
        groupKey: "weekday:3",
        label: "09:00 · 60%",
      },
    });

    const grid = screen.getByRole("grid");
    expect(grid).toHaveAttribute("aria-readonly", "true");
    expect(grid).toHaveAccessibleDescription(lock);
    expect(document.querySelector(".meeting-calendar")).toHaveClass(
      "meeting-calendar--pick-locked",
    );
    // Only the confirmed meeting is drawn, with its own label in view: the
    // pick is not drawn (or selected) on top of it.
    expect(
      document.querySelector(".meeting-calendar__block--selected"),
    ).toBeNull();
    expect(
      document.querySelector(".meeting-calendar__block--confirmed"),
    ).toHaveTextContent("Confirmed");
    expect(document.querySelectorAll('[aria-selected="true"]')).toHaveLength(0);
    const legend = screen.getByRole("list", { name: "Calendar legend" });
    expect(within(legend).queryByText("Selected window")).toBeNull();
    expect(within(legend).getByText("Confirmed meeting")).toBeInTheDocument();
    // Nothing previews a pick: not the picker's candidate, not the pointer.
    expect(
      document.querySelector(".meeting-calendar__block--preview"),
    ).toBeNull();
    await userEvent.hover(cell(4));
    expect(
      document.querySelector(".meeting-calendar__block--preview"),
    ).toBeNull();
    // No cell offers a pick: a time that could start one says why it cannot.
    document.querySelectorAll("[data-cell-idx]").forEach((element) => {
      expect(element).toHaveAttribute("aria-disabled", "true");
    });
    expect(cell(4)).toHaveAttribute(
      "aria-label",
      expect.stringContaining(lock),
    );
    expect(cell(4).getAttribute("aria-label")).not.toMatch(/Starts a/);
    expect(cell(7)).toHaveAttribute(
      "aria-label",
      expect.stringContaining("Not enough time remains"),
    );
    // The tab stop is the confirmed meeting; no click or key picks.
    expect(tabbableCells()).toEqual([cell(1)]);
    await userEvent.click(cell(4));
    cell(5).focus();
    await userEvent.keyboard("{Enter} ");
    expect(onSelect).not.toHaveBeenCalled();
  });
});
