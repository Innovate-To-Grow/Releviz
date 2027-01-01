/**
 * @jest-environment jsdom
 */

import "@testing-library/jest-dom";

import { screen } from "@testing-library/react";
import {
  resetCalendar,
  renderCalendar,
  cell,
} from "@/__tests__/components/calendar/support/calendar";
import {
  weeklyEvent,
  recommendation,
  results,
  dateEvent,
  DATE_NOW,
} from "@/__tests__/components/calendar/support/calendar-events";

describe("MeetingCalendar", () => {
  beforeEach(resetCalendar);

  test("keeps the share and rank text on an open cell inside a ranked window that ends at a block", () => {
    // Monday 10:00–10:30 (index 2) is blocked; the 09:00 window (indices
    // 0–1) ends right before it, so it is still ranked and drawn. Its
    // second cell cannot start a meeting of its own but is not blocked.
    const blockedEvent = {
      ...weeklyEvent,
      slotGroups: weeklyEvent.slotGroups.map((group) => ({
        ...group,
        slots: group.slots.map((slot) => ({
          ...slot,
          blocked: slot.index === 2,
        })),
      })),
    };
    const earlyRecommendation = {
      ...recommendation,
      slotIndices: [0, 1],
      localStart: "09:00",
      localEnd: "10:00",
      suggestedStartsAt: "2026-09-14T09:00:00Z",
      suggestedEndsAt: "2026-09-14T10:00:00Z",
      label: "Mon 09:00–10:00",
    };
    renderCalendar({
      event: blockedEvent,
      results: { ...results, recommendations: [earlyRecommendation] },
    });

    const block = document.querySelector(".meeting-calendar__block--rank");
    expect(block).toHaveAttribute("data-rank", "1");
    expect(block.style.getPropertyValue("--rv-cal-row")).toBe("0");
    expect(cell(0)).toHaveAttribute("data-state", "startable");
    expect(cell(1)).toHaveAttribute("data-state", "blocked");
    expect(cell(1)).not.toHaveAttribute("data-blocked-slot");
    expect(cell(1)).toHaveTextContent("83%");
    expect(cell(1).getAttribute("title").split("\n")).toEqual([
      expect.stringMatching(/^Mon, Sep 14, /),
      "Free in this slot: weighted 83%, unweighted 80% of 12 responses.",
      "A 60-minute meeting starting here would overlap a blocked time.",
      "Inside recommended time #1.",
    ]);
    expect(cell(1).getAttribute("aria-label")).not.toContain(
      "This time is blocked",
    );
    expect(cell(2)).toHaveAttribute("data-blocked-slot", "true");
    expect(cell(2).getAttribute("aria-label")).not.toContain(
      "Inside recommended time",
    );
  });

  test("describes a blocked slot by its state alone before the first snapshot", () => {
    const blockedDateEvent = {
      ...dateEvent,
      slotGroups: dateEvent.slotGroups.map((group, day) => ({
        ...group,
        slots: group.slots.map((slot, row) => ({
          ...slot,
          blocked: day === 0 && row === 1,
        })),
      })),
    };
    renderCalendar({ event: blockedDateEvent, results: null, now: DATE_NOW });

    expect(cell(0)).toHaveAttribute("data-state", "blocked");
    expect(cell(1)).toHaveAttribute("data-state", "blocked");
    expect(cell(2)).toHaveAttribute("data-state", "startable");
    expect(cell(1)).toHaveAttribute("data-blocked-slot", "true");
    expect(cell(1).textContent).toBe("");
    expect(cell(1).getAttribute("aria-label")).toMatch(
      /^Thu, Aug 20, .* This time is blocked for the event\.$/,
    );
    expect(cell(1).getAttribute("aria-label")).not.toContain(
      "No availability snapshot yet.",
    );
    // The open slot before it is only unpickable because its window would
    // run into the block; it is still described like any open cell.
    expect(cell(0)).not.toHaveAttribute("data-blocked-slot");
    expect(cell(0).getAttribute("aria-label")).toContain(
      "No availability snapshot yet. A 60-minute meeting starting here would overlap a blocked time.",
    );
    expect(cell(0).getAttribute("aria-label")).not.toContain(
      "This time is blocked",
    );
    expect(cell(2).getAttribute("aria-label")).toContain(
      "No availability snapshot yet.",
    );
    expect(cell(2).getAttribute("title")).toContain(
      "No availability snapshot yet.\nStarts a 60-minute window",
    );
    // The blocked note stays out of the calendar; it is not a paint surface.
    expect(screen.queryByRole("note")).toBeNull();
    expect(
      document.querySelector("[data-blocked-paint], [data-blocked]"),
    ).toBeNull();
  });
});
