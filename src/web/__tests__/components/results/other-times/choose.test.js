/**
 * @jest-environment jsdom
 */

import "@/__tests__/components/results/support/api-mocks";

import "@testing-library/jest-dom";

import { resultsAreCurrent } from "@/__tests__/components/results/support/freshness";
import { render, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { resetPanel } from "@/__tests__/components/results/support/panel";
import {
  DATED_NOW,
  datedEvent,
} from "@/__tests__/components/results/fixtures/dates";
import {
  mockDatedSnapshot,
  PickingTimeTable,
  openOtherTimes,
  otherChips,
  textsOf,
} from "@/__tests__/components/results/fixtures/other-times";
import { timeTableProps } from "@/__tests__/components/results/fixtures/time-table";

beforeEach(resetPanel);

test("Other times picks any open time with one click, like Recommended times", async () => {
  const nowSpy = jest.spyOn(Date, "now").mockReturnValue(DATED_NOW);
  try {
    mockDatedSnapshot();
    const onSelect = jest.fn();
    render(<PickingTimeTable {...timeTableProps(datedEvent, { onSelect })} />);
    await resultsAreCurrent(7);
    const finalize = document.getElementById("organizer-finalize");
    const other = document.getElementById("organizer-other-times");
    expect(finalize).toContainElement(other);
    expect(other).not.toHaveAttribute("open");
    expect(
      within(other.querySelector("summary")).getByRole("heading", {
        level: 5,
        name: "Other times",
      }),
    ).toBeInTheDocument();
    // Summed up like the recommended times: how many there are.
    expect(other.querySelector("summary")).toHaveTextContent(
      "3 open times · recommended or not",
    );

    await openOtherTimes();
    expect(other).toHaveTextContent(
      "Any open time the calendar lets you pick, recommended or not. Choose a day, then click a start time: each starts a 60-minute meeting. Recommended times show their exact weighted share; any other shows up to its lowest slot's, since people must be free for all of it. Times are in UTC.",
    );
    // One date: no week stepper, one day, already open.
    expect(
      within(other).queryByRole("group", { name: "Dates shown" }),
    ).toBeNull();
    const days = within(
      within(other).getByRole("group", { name: "Day" }),
    ).getAllByRole("button");
    expect(days).toHaveLength(1);
    expect(days[0]).toHaveAttribute("aria-pressed", "true");

    // Every start the calendar would accept, as chips: times, the weighted
    // share, and the rank when it is also recommended.
    const list = within(other).getByRole("list", {
      name: /^Start times on /,
    });
    expect(list).toHaveClass("ranked-chips");
    let chips = otherChips(other);
    expect(
      textsOf(chips.map((chip) => chip.querySelector(".ranked-chip__title"))),
    ).toEqual(["09:00", "09:30", "10:00"]);
    expect(
      textsOf(chips.map((chip) => chip.querySelector(".ranked-chip__share"))),
    ).toEqual(["50% weighted", "90% weighted", "40% weighted"]);
    expect(chips[0].querySelector(".ranked-chip__rank")).toHaveTextContent(
      "#2",
    );
    expect(chips[1].querySelector(".ranked-chip__rank")).toHaveTextContent(
      "#1",
    );
    expect(chips[2].querySelector(".ranked-chip__rank")).toBeNull();
    expect(chips[2]).toHaveClass("ranked-chip--plain");
    // The name carries the whole window and its day; the rank is read once.
    expect(chips[0]).toHaveAccessibleName(
      /^09:00\s*–10:00 50% weighted\s*, Thu, Aug 20, recommended #2, select this time$/,
    );
    // One Tab stop for the list.
    expect(chips.map((chip) => chip.tabIndex)).toEqual([0, -1, -1]);
    const detail = () => other.querySelector(".ranked-chips__detail");
    expect(detail()).toHaveTextContent(
      /09:00–10:00 · 50% weighted · recommended #2$/,
    );
    await userEvent.hover(chips[2]);
    expect(detail()).toHaveTextContent(/10:00–11:00 · up to 40% weighted$/);
    // With recommendations and open times, Finalize points at both.
    expect(finalize).toHaveTextContent(
      "Pick a time on the calendar, or choose a recommended or other time above.",
    );

    // A time nobody recommended: one click selects it like a calendar pick;
    // the chip turns pressed and keeps focus.
    await userEvent.click(chips[2]);
    expect(onSelect).toHaveBeenLastCalledWith(
      expect.objectContaining({
        source: "picker",
        channel: "inperson",
        slotIndices: [2, 3],
        startsAt: "2026-08-20T10:00:00Z",
        metrics: expect.objectContaining({ exact: false, weighted: 0.4 }),
      }),
    );
    chips = otherChips(other);
    expect(chips[2]).toHaveAttribute("aria-pressed", "true");
    expect(chips[2]).toHaveAccessibleName(/selected time$/);
    expect(chips[2].querySelector(".ranked-chip__check")).not.toBeNull();
    expect(chips[2]).toHaveFocus();
    expect(chips.map((chip) => chip.tabIndex)).toEqual([-1, -1, 0]);
    expect(within(other).getByRole("status")).toHaveTextContent(
      "Selected Thu, Aug 20, 10:00–11:00.",
    );

    // A recommended time picked here is that recommendation, and the chip
    // under Recommended times shows it too.
    await userEvent.click(chips[0]);
    expect(onSelect).toHaveBeenLastCalledWith(
      expect.objectContaining({
        source: "picker",
        slotIndices: [0, 1],
        metrics: expect.objectContaining({ exact: true, rank: 2 }),
      }),
    );
    chips = otherChips(other);
    expect(chips.map((chip) => chip.getAttribute("aria-pressed"))).toEqual([
      "true",
      "false",
      "false",
    ]);
    const rail = document.getElementById("organizer-recommended-times");
    expect(
      within(rail).getByRole("button", { name: /selected time/ }),
    ).toHaveTextContent("#2");
  } finally {
    nowSpy.mockRestore();
  }
});
