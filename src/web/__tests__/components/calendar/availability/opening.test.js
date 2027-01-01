/**
 * @jest-environment jsdom
 */

import "@testing-library/jest-dom";

import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import MeetingCalendar from "@/components/schedule/MeetingCalendar";
import {
  resetCalendar,
  renderCalendar,
  columnHeaders,
  cell,
} from "@/__tests__/components/calendar/support/calendar";
import {
  weeklyEvent,
  results,
  NOW,
} from "@/__tests__/components/calendar/support/calendar-events";

describe("MeetingCalendar", () => {
  beforeEach(resetCalendar);

  test("opens on the week of the top recommendation with dated day columns", () => {
    renderCalendar();

    const grid = screen.getByRole("grid");
    expect(grid).toHaveAccessibleName(
      "Meeting time calendar, Sep 13 – 19, 2026",
    );
    expect(grid.getAttribute("aria-label")).toMatch(/^Meeting time calendar/);
    expect(columnHeaders()).toEqual(["Mon, Sep 14", "Wed, Sep 16"]);
    const [monday, wednesday] = within(grid)
      .getAllByRole("columnheader")
      .slice(1);
    expect(within(monday).getByText("Mon")).toBeInTheDocument();
    expect(within(monday).getByText("Sep 14")).toBeInTheDocument();
    expect(within(wednesday).getByText("Wed")).toBeInTheDocument();
    expect(within(wednesday).getByText("Sep 16")).toBeInTheDocument();
    expect(screen.getByText("Sep 13 – 19, 2026")).toHaveTextContent(
      /Sep.*2026/,
    );
    expect(
      within(grid)
        .getAllByRole("rowheader")
        .map((h) => h.textContent),
    ).toEqual(["9:00 AM", "9:30 AM", "10:00 AM", "10:30 AM"]);
    expect(document.querySelectorAll("[data-cell-idx]")).toHaveLength(8);
    expect(screen.queryByText("Available", { exact: true })).toBeNull();
    expect(
      within(screen.getByRole("list", { name: "Calendar legend" })).queryByText(
        "Available",
        { exact: true },
      ),
    ).toBeNull();
  });

  test("shades cells by the weighted share and toggles to unweighted", async () => {
    renderCalendar();

    expect(cell(0)).toHaveTextContent("50%");
    expect(cell(1)).toHaveTextContent("83%");
    expect(cell(6)).toHaveTextContent("20%");
    const weightedBackground = cell(1).style.backgroundColor;
    expect(weightedBackground).toMatch(/^rgb\(/);
    expect(cell(1)).toHaveAttribute("data-level", "partial");
    expect(cell(1)).toHaveAttribute(
      "aria-label",
      expect.stringContaining(
        "Free in this slot: weighted 83%, unweighted 80% of 12 responses.",
      ),
    );
    expect(cell(6)).toHaveAttribute(
      "aria-label",
      expect.stringContaining(
        "Free in this slot: weighted 20%, unweighted 15% of 12 responses.",
      ),
    );

    const shading = screen.getByRole("group", { name: "Shading" });
    const weighted = within(shading).getByRole("button", { name: "Weighted" });
    const unweighted = within(shading).getByRole("button", {
      name: "Unweighted",
    });
    expect(weighted).toHaveAttribute("aria-pressed", "true");
    expect(unweighted).toHaveAttribute("aria-pressed", "false");
    expect(
      screen.getByText("0% → 100% of responses free in a slot (weighted)"),
    ).toBeInTheDocument();

    await userEvent.click(unweighted);

    expect(unweighted).toHaveAttribute("aria-pressed", "true");
    expect(weighted).toHaveAttribute("aria-pressed", "false");
    expect(cell(0)).toHaveTextContent("45%");
    expect(cell(1)).toHaveTextContent("80%");
    expect(cell(6)).toHaveTextContent("15%");
    expect(cell(1).style.backgroundColor).not.toBe(weightedBackground);
    expect(
      screen.getByText("0% → 100% of responses free in a slot (unweighted)"),
    ).toBeInTheDocument();
    // The accessible description always carries both figures.
    expect(cell(1)).toHaveAttribute(
      "aria-label",
      expect.stringContaining(
        "Free in this slot: weighted 83%, unweighted 80% of 12 responses.",
      ),
    );
  });

  test("offers the channel group only for mixed events and never uses tabs", async () => {
    const { onChannelChange, rerender } = renderCalendar({
      event: { ...weeklyEvent, mode: "mixed" },
    });

    const channelGroup = screen.getByRole("group", { name: "Meeting channel" });
    const inPerson = within(channelGroup).getByRole("button", {
      name: "In person",
    });
    const virtual = within(channelGroup).getByRole("button", {
      name: "Virtual",
    });
    expect(inPerson).toHaveAttribute("aria-pressed", "true");
    expect(virtual).toHaveAttribute("aria-pressed", "false");
    expect(screen.queryAllByRole("tab")).toHaveLength(0);

    await userEvent.click(virtual);
    expect(onChannelChange).toHaveBeenCalledTimes(1);
    expect(onChannelChange).toHaveBeenCalledWith("virtual");

    rerender(
      <MeetingCalendar
        event={weeklyEvent}
        results={results}
        channel="inperson"
        onSelect={jest.fn()}
        onChannelChange={onChannelChange}
        now={NOW}
      />,
    );
    expect(screen.queryByRole("group", { name: "Meeting channel" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Virtual" })).toBeNull();
    expect(screen.queryAllByRole("tab")).toHaveLength(0);
  });
});
