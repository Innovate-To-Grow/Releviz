/**
 * @jest-environment jsdom
 */

import "@/__tests__/components/organizer/support/workspace-mocks";

import "@testing-library/jest-dom";

import { resultsAreCurrent } from "@/__tests__/components/results/support/freshness";
import { screen, within } from "@testing-library/react";
import { resetServer } from "@/__tests__/components/organizer/support/server";
import { renderView } from "@/__tests__/components/organizer/support/workspace";
import { toggleRecommendedTimes } from "@/__tests__/components/organizer/support/calendar";

describe("scaled organizer workspace", () => {
  beforeEach(resetServer);

  test("keeps the ranked list and the empty Finalize step collapsed under the calendar", async () => {
    renderView();
    await screen.findByText("Ada Faculty");
    await resultsAreCurrent(3);

    const finalizeSection = document.getElementById("organizer-finalize");
    expect(finalizeSection).toHaveTextContent("No time selected yet");
    expect(
      within(finalizeSection).queryByRole("button", {
        name: "Browse results",
      }),
    ).not.toBeInTheDocument();
    // Two steps stack under the calendar, both closed: Blocked times
    // (nearest the surface it paints), then Finalize, which holds the
    // recommended times.
    const stack = finalizeSection.closest(".time-table__sections");
    expect(stack).not.toBeNull();
    expect(Array.from(stack.children).map((step) => step.id)).toEqual([
      "organizer-blocked-times",
      "organizer-finalize",
    ]);
    expect(
      document
        .getElementById("organizer-results")
        .querySelector(".meeting-calendar + .time-table__sections"),
    ).toBe(stack);
    const rail = document.querySelector("details.organizer-recommended-times");
    expect(finalizeSection).toContainElement(rail);
    expect(rail).not.toHaveAttribute("open");
    expect(finalizeSection).not.toHaveAttribute("open");
    expect(
      document.querySelector("details.organizer-blocked-times"),
    ).not.toHaveAttribute("open");
    // While the recommended times are closed the calendar outlines none and
    // its legend does not mention them.
    expect(document.querySelector(".meeting-calendar__block--rank")).toBeNull();
    expect(screen.queryByText("Recommended time")).not.toBeInTheDocument();

    // Opening them means opening Finalize first.
    await toggleRecommendedTimes();
    expect(finalizeSection).toHaveAttribute("open");
    expect(rail).toHaveAttribute("open");
    expect(screen.getByText("Recommended time")).toBeInTheDocument();

    await toggleRecommendedTimes();
    expect(rail).not.toHaveAttribute("open");
    expect(finalizeSection).toHaveAttribute("open");
    expect(screen.queryByText("Recommended time")).not.toBeInTheDocument();
  });
});
