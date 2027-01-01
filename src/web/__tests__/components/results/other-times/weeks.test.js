/**
 * @jest-environment jsdom
 */

import "@/__tests__/components/results/support/api-mocks";

import "@testing-library/jest-dom";

import { resultsAreCurrent } from "@/__tests__/components/results/support/freshness";
import { render, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { fetchEventResults } from "@/lib/api/events";
import { formatWeekLabel } from "@/lib/meetingWindows";
import { resetPanel } from "@/__tests__/components/results/support/panel";
import {
  PickingTimeTable,
  openOtherTimes,
  textsOf,
  otherChips,
} from "@/__tests__/components/results/fixtures/other-times";
import { timeTableProps } from "@/__tests__/components/results/fixtures/time-table";
import { weeklyEvent } from "@/__tests__/components/results/fixtures/weekly";

beforeEach(resetPanel);

test("Other times pages a weekly event by week in its own time zone", async () => {
  // Wednesday 23:30 in Los Angeles is already Thursday in UTC. Four weeks
  // from the event-local Wednesday end on Monday 19 October; counted from
  // the UTC Thursday they would reach Wednesday 21 October.
  const nowSpy = jest
    .spyOn(Date, "now")
    .mockReturnValue(Date.parse("2026-09-24T06:30:00Z"));
  try {
    fetchEventResults.mockResolvedValue({
      status: "fresh",
      requestedRevision: 1,
      computedRevision: 1,
      results: {
        countedResponseTotal: 2,
        channels: {
          inperson: {
            weighted: [0.5, 0.5, 0, 1, 1, 1, 1, 1],
            unweighted: [0.5, 0.5, 0, 1, 1, 1, 1, 1],
          },
        },
        recommendations: [],
        recommendationBasis: { ruleVersion: 2, status: "no_viable_windows" },
      },
    });
    const onSelect = jest.fn();
    render(
      <PickingTimeTable
        {...timeTableProps(
          { ...weeklyEvent, timezone: "America/Los_Angeles" },
          { onSelect },
        )}
      />,
    );
    await resultsAreCurrent(1);
    const other = document.getElementById("organizer-other-times");
    expect(other.querySelector("summary")).toHaveTextContent(
      "21 open times in the next 4 weeks · recommended or not",
    );
    await openOtherTimes();
    const stepper = within(other).getByRole("group", { name: "Week shown" });
    const earlier = within(stepper).getByRole("button", {
      name: "Earlier days",
    });
    const later = within(stepper).getByRole("button", { name: "Later days" });
    const dayButtons = () =>
      within(within(other).getByRole("group", { name: "Day" })).getAllByRole(
        "button",
      );
    const pressedDay = () =>
      dayButtons().find(
        (button) => button.getAttribute("aria-pressed") === "true",
      );
    const shares = () =>
      textsOf(
        otherChips(other).map((chip) =>
          chip.querySelector(".ranked-chip__share"),
        ),
      );

    // The first week is the event-local one, starting on Monday the 28th.
    expect(stepper).toHaveTextContent(formatWeekLabel("2026-09-27"));
    // The ends stay focusable and say they are inactive.
    expect(earlier).toHaveAttribute("aria-disabled", "true");
    expect(later).toHaveAttribute("aria-disabled", "false");
    expect(dayButtons()).toHaveLength(2);
    expect(pressedDay()).toHaveTextContent(/Mon\s*Sep 28/);
    // Monday's later windows run into a 0% slot: nobody can attend them in
    // full, so their chips read as the weak options they are.
    expect(shares()).toEqual(["50% weighted", "0% weighted", "0% weighted"]);
    expect(
      otherChips(other).map((chip) =>
        chip.classList.contains("ranked-chip--nobody"),
      ),
    ).toEqual([false, true, true]);
    // Nothing recommended, so Finalize points at Other times only.
    expect(document.getElementById("organizer-finalize")).toHaveTextContent(
      "Pick a time on the calendar, or choose one under Other times above.",
    );

    // The last week offered holds only Monday the 19th.
    await userEvent.click(later);
    await userEvent.click(later);
    await userEvent.click(later);
    expect(stepper).toHaveTextContent(formatWeekLabel("2026-10-18"));
    expect(later).toHaveAttribute("aria-disabled", "true");
    expect(later).toHaveFocus();
    await userEvent.click(later);
    expect(stepper).toHaveTextContent(formatWeekLabel("2026-10-18"));
    expect(dayButtons()).toHaveLength(1);
    expect(pressedDay()).toHaveTextContent(/Mon\s*Oct 19/);

    // Another day's chips.
    await userEvent.click(earlier);
    await userEvent.click(dayButtons()[1]);
    expect(pressedDay()).toHaveTextContent(/Wed\s*Oct 14/);
    expect(shares()).toEqual([
      "100% weighted",
      "100% weighted",
      "100% weighted",
    ]);

    // A start that passed since the chips were built is refused, and the
    // chips catch up with the clock.
    await userEvent.click(earlier);
    await userEvent.click(earlier);
    expect(pressedDay()).toHaveTextContent(/Mon\s*Sep 28/);
    // Monday 09:15 in Los Angeles.
    nowSpy.mockReturnValue(Date.parse("2026-09-28T16:15:00Z"));
    await userEvent.click(otherChips(other)[0]);
    expect(onSelect).not.toHaveBeenCalled();
    expect(within(other).getByRole("status")).toHaveTextContent(
      "That time has just started. Pick another one.",
    );
    await waitFor(() => expect(otherChips(other)).toHaveLength(2));
    expect(pressedDay()).toHaveTextContent(/Mon\s*Sep 28/);
    // The refused chip is gone; focus moves to the one now in its place.
    await waitFor(() => expect(otherChips(other)[0]).toHaveFocus());

    // Arrow keys, Home and End move between the start times.
    await userEvent.keyboard("{ArrowRight}");
    expect(otherChips(other)[1]).toHaveFocus();
    await userEvent.keyboard("{Home}");
    expect(otherChips(other)[0]).toHaveFocus();
    await userEvent.keyboard("{End}");
    expect(otherChips(other)[1]).toHaveFocus();
    expect(otherChips(other).map((chip) => chip.tabIndex)).toEqual([-1, 0]);
  } finally {
    nowSpy.mockRestore();
  }
});
