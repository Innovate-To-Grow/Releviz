/**
 * @jest-environment jsdom
 */

import "@/__tests__/components/organizer/support/workspace-mocks";

import "@testing-library/jest-dom";

import { resultsAreCurrent } from "@/__tests__/components/results/support/freshness";
import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { fetchEventResults } from "@/lib/api/events";
import { resetServer } from "@/__tests__/components/organizer/support/server";
import { renderView } from "@/__tests__/components/organizer/support/workspace";
import { toggleRecommendedTimes } from "@/__tests__/components/organizer/support/calendar";

describe("scaled organizer workspace", () => {
  beforeEach(resetServer);

  test("switches the calendar channel when a virtual result is chosen", async () => {
    fetchEventResults.mockResolvedValue({
      status: "fresh",
      requestedRevision: 3,
      computedRevision: 3,
      generatedAt: "2026-08-20T08:00:00Z",
      results: {
        recommendations: [
          {
            rank: 1,
            label: "Thursday 9:00 AM online",
            channel: "virtual",
            groupKey: "2026-08-20",
            slotIndices: [0, 1],
            suggestedStartsAt: "2026-08-20T09:00:00Z",
            suggestedEndsAt: "2026-08-20T10:00:00Z",
            weightedAvailability: 0.9,
            unweightedAvailability: 0.8,
            fullyAvailableParticipantTotal: 700,
          },
        ],
      },
    });
    renderView();
    await resultsAreCurrent(3);

    const channelGroup = screen.getByRole("group", {
      name: "Meeting channel",
    });
    expect(
      within(channelGroup).getByRole("button", { name: "In person" }),
    ).toHaveAttribute("aria-pressed", "true");
    expect(
      within(channelGroup).getByRole("button", { name: "Virtual" }),
    ).toHaveAttribute("aria-pressed", "false");

    await toggleRecommendedTimes();
    await userEvent.click(
      screen.getByRole("button", { name: /choose this time/i }),
    );

    expect(
      within(channelGroup).getByRole("button", { name: "Virtual" }),
    ).toHaveAttribute("aria-pressed", "true");
    expect(
      within(channelGroup).getByRole("button", { name: "In person" }),
    ).toHaveAttribute("aria-pressed", "false");
    expect(
      screen.getByRole("button", { name: /selected time/i }),
    ).toHaveAttribute("aria-pressed", "true");
    const finalizeSection = document.getElementById("organizer-finalize");
    expect(finalizeSection).toHaveAttribute("open");
    expect(finalizeSection).toHaveTextContent("Thursday 9:00 AM online");
    expect(finalizeSection).toHaveTextContent("Virtual");
    expect(finalizeSection).toHaveTextContent("Recommended #1");
    expect(finalizeSection).not.toHaveTextContent("In person");
    expect(
      document.getElementById("organizer-recommended-times"),
    ).toHaveAttribute("open");
    expect(
      screen.getByRole("button", { name: /selected time/i }),
    ).toHaveFocus();
  });

  test("selects a legacy recommendation without moving the page", async () => {
    fetchEventResults.mockResolvedValueOnce({
      status: "fresh",
      requestedRevision: 3,
      computedRevision: 3,
      results: {
        recommendations: [
          {
            rank: 1,
            label: "Legacy result",
            channel: "virtual",
            startsAt: "2026-08-20T09:00:00Z",
            endsAt: "2026-08-20T10:00:00Z",
            weightedAvailability: 0.8,
            unweightedAvailability: 0.7,
            fullyAvailableParticipantTotal: 600,
          },
        ],
      },
    });
    renderView();

    await screen.findByText("Legacy result");
    await toggleRecommendedTimes();
    await userEvent.click(
      screen.getByRole("button", { name: /choose this time/i }),
    );

    expect(HTMLElement.prototype.scrollIntoView).not.toHaveBeenCalled();
    expect(document.getElementById("organizer-finalize")).toHaveTextContent(
      "Legacy result",
    );
  });
});
