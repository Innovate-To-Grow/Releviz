/**
 * @jest-environment jsdom
 */

import "@/__tests__/components/organizer/support/workspace-mocks";

import "@testing-library/jest-dom";

import { resultsAreCurrent } from "@/__tests__/components/results/support/freshness";
import { act, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { previewFinalMeeting } from "@/lib/api/events";
import { resetServer } from "@/__tests__/components/organizer/support/server";
import { renderView } from "@/__tests__/components/organizer/support/workspace";
import { event } from "@/__tests__/components/organizer/support/event";
import { toggleRecommendedTimes } from "@/__tests__/components/organizer/support/calendar";

describe("scaled organizer workspace", () => {
  beforeEach(resetServer);

  test("keeps the names the end-to-end flow queries unique across the workspace", async () => {
    previewFinalMeeting.mockResolvedValue({
      attendance: {
        availableParticipantTotal: 700,
        partialParticipantTotal: 100,
        unavailableParticipantTotal: 50,
        unansweredParticipantTotal: 150,
        excludedParticipantTotal: 0,
        participants: [
          {
            participantId: "member-1",
            name: "Grace Faculty",
            status: "available",
            minimumAvailability: 1,
          },
        ],
      },
      recipientCount: 0,
      email: null,
      sample: null,
    });
    renderView(jest.fn(), { ...event, status: "active" });
    await resultsAreCurrent(3);

    // Playwright's getByRole("heading", { name }) is a substring match, so
    // only the panel title and the Finalize step may mention them.
    expect(screen.getAllByRole("heading", { name: /time table/i })).toEqual([
      screen.getByRole("heading", { level: 3, name: "Time Table" }),
    ]);
    expect(screen.queryAllByRole("heading", { name: /results/i })).toEqual([]);
    expect(screen.getAllByRole("heading", { name: /finali[sz]/i })).toEqual([
      screen.getByRole("heading", { level: 4, name: "Finalize" }),
    ]);
    expect(
      screen.getByText("Group availability for a 60-minute meeting.", {
        exact: false,
      }),
    ).toBeInTheDocument();

    // The pick buttons live in the recommended times only (inside Finalize,
    // no landmark of their own); the calendar itself exposes exactly one tab
    // stop and no buttons.
    const rail = document.querySelector("details.organizer-recommended-times");
    expect(
      screen.queryByRole("complementary", { name: "Recommended times" }),
    ).not.toBeInTheDocument();
    const chooseButtons = screen.getAllByRole("button", {
      name: /choose this time/i,
    });
    expect(chooseButtons).toHaveLength(1);
    chooseButtons.forEach((button) => expect(rail).toContainElement(button));
    const grid = screen.getByRole("grid", { name: /^Meeting time calendar/ });
    expect(within(grid).queryAllByRole("button")).toHaveLength(0);
    expect(
      within(grid)
        .getAllByRole("gridcell")
        .filter((gridcell) => gridcell.tabIndex === 0),
    ).toHaveLength(1);
    expect(screen.queryByText("Available", { exact: true })).toBeNull();

    await toggleRecommendedTimes();
    await userEvent.click(chooseButtons[0]);
    const chosen = screen.getByRole("button", { name: /selected time/i });
    expect(chosen).toHaveAttribute("aria-pressed", "true");
    expect(rail).toHaveAttribute("open");
    expect(chosen).toBeVisible();
    // The chip keeps focus, and revealing the chosen window scrolls the
    // calendar, never the page: the organizer is already in Finalize.
    expect(chosen).toHaveFocus();
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    expect(HTMLElement.prototype.scrollIntoView).not.toHaveBeenCalled();

    await screen.findByText("Attendance review is current for this candidate.");
    // The attendance tile is the only element whose whole text is "Available":
    // the per-person table spells out "Fully available" instead.
    expect(screen.getAllByText("Available", { exact: true })).toHaveLength(1);
    expect(
      within(screen.getByRole("region", { name: "Attendance by person" }))
        .getByRole("rowheader", { name: "Grace Faculty" })
        .closest("tr"),
    ).toHaveTextContent("Fully available");
    expect(
      screen.getAllByRole("heading", { name: /time table/i }),
    ).toHaveLength(1);
    expect(
      screen.getAllByRole("heading", { name: /finali[sz]/i }),
    ).toHaveLength(1);
  });
});
