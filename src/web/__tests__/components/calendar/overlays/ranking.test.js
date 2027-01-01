/**
 * @jest-environment jsdom
 */

import "@testing-library/jest-dom";

import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import MeetingCalendar from "@/components/schedule/MeetingCalendar";
import {
  resetCalendar,
  renderCalendar,
  columnHeaders,
} from "@/__tests__/components/calendar/support/calendar";
import {
  recommendation,
  results,
  weeklyEvent,
  NOW,
} from "@/__tests__/components/calendar/support/calendar-events";

describe("MeetingCalendar", () => {
  beforeEach(resetCalendar);

  test("draws ranked windows as positioned blocks in every visible week", async () => {
    renderCalendar();

    const rankBlock = () =>
      document.querySelector(".meeting-calendar__block--rank");
    expect(
      document.querySelectorAll(".meeting-calendar__block--rank"),
    ).toHaveLength(1);
    expect(rankBlock()).toHaveClass("meeting-calendar__block--best");
    expect(rankBlock()).toHaveAttribute("data-rank", "1");
    expect(
      rankBlock().querySelector(".meeting-calendar__rank"),
    ).toHaveTextContent("#1");
    expect(rankBlock().style.getPropertyValue("--rv-cal-col")).toBe("0");
    expect(rankBlock().style.getPropertyValue("--rv-cal-row")).toBe("1");
    expect(rankBlock().style.getPropertyValue("--rv-cal-span")).toBe("2");
    expect(
      document.querySelector(".meeting-calendar__overlays"),
    ).toHaveAttribute("aria-hidden", "true");
    expect(screen.getByText("Recommended time")).toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "Next week" }));

    expect(columnHeaders()).toEqual(["Mon, Sep 21", "Wed, Sep 23"]);
    expect(
      document.querySelectorAll(".meeting-calendar__block--rank"),
    ).toHaveLength(1);
    expect(rankBlock()).toHaveClass("meeting-calendar__block--best");
    expect(
      rankBlock().querySelector(".meeting-calendar__rank"),
    ).toHaveTextContent("#1");
    expect(rankBlock().style.getPropertyValue("--rv-cal-col")).toBe("0");
    expect(rankBlock().style.getPropertyValue("--rv-cal-row")).toBe("1");
    expect(rankBlock().style.getPropertyValue("--rv-cal-span")).toBe("2");
  });

  test("emphasizes the ranked window the organizer points at", () => {
    const runnerUp = {
      ...recommendation,
      rank: 2,
      slotIndices: [4, 5],
      groupKey: "weekday:3",
      weekday: 3,
      localStart: "09:00",
      localEnd: "10:00",
      suggestedStartsAt: "2026-09-16T09:00:00Z",
      suggestedEndsAt: "2026-09-16T10:00:00Z",
      label: "Wed 09:00–10:00",
    };
    const twoResults = {
      ...results,
      recommendations: [recommendation, runnerUp],
    };
    const block = (rank) =>
      document.querySelector(
        `.meeting-calendar__block--rank[data-rank="${rank}"]`,
      );
    const { rerender } = renderCalendar({
      results: twoResults,
      highlightRank: 1,
    });
    expect(block(1)).toHaveClass("meeting-calendar__block--highlight");
    expect(block(2)).not.toHaveClass("meeting-calendar__block--highlight");

    rerender(
      <MeetingCalendar
        event={weeklyEvent}
        results={twoResults}
        channel="inperson"
        onSelect={jest.fn()}
        onChannelChange={jest.fn()}
        now={NOW}
        highlightRank={2}
      />,
    );
    expect(block(1)).not.toHaveClass("meeting-calendar__block--highlight");
    expect(block(2)).toHaveClass("meeting-calendar__block--highlight");
  });
});
