/**
 * @jest-environment jsdom
 */

import "@/__tests__/components/organizer/support/workspace-mocks";

import "@testing-library/jest-dom";

import { screen } from "@testing-library/react";
import { fetchEventResults } from "@/lib/api/events";
import { resetServer } from "@/__tests__/components/organizer/support/server";
import { renderView } from "@/__tests__/components/organizer/support/workspace";

describe("scaled organizer workspace", () => {
  beforeEach(resetServer);

  test("shows the previous snapshot while a newer result revision is refreshing", async () => {
    fetchEventResults.mockResolvedValueOnce({
      status: "refreshing",
      requestedRevision: 4,
      computedRevision: 3,
      generatedAt: "2026-08-20T08:00:00Z",
      results: {
        recommendations: [
          {
            rank: 1,
            label: "Previous best window",
            channel: "virtual",
            suggestedStartsAt: "2026-08-20T09:00:00Z",
            suggestedEndsAt: "2026-08-20T10:00:00Z",
            weightedAvailability: 0.7,
            unweightedAvailability: 0.6,
            fullyAvailableParticipantTotal: 600,
          },
        ],
      },
    });
    renderView();

    expect(
      await screen.findByText(
        /Results are updating\. Showing the last calculated results meanwhile\./,
      ),
    ).toBeInTheDocument();
    // Named once in the collapsed summary and once in the list itself.
    // Named in the collapsed summary, on the chip, and in the detail line.
    expect(screen.getAllByText(/Previous best window/)).toHaveLength(3);
  });
});
