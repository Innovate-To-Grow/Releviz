/**
 * @jest-environment jsdom
 */

import "@/__tests__/components/organizer/support/workspace-mocks";

import "@testing-library/jest-dom";

import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import {
  fetchEvent,
  fetchEventActivity,
  fetchEventResults,
} from "@/lib/api/events";
import { fetchRoster } from "@/lib/api/roster";
import { resetServer } from "@/__tests__/components/organizer/support/server";
import {
  resetLive,
  restoreLive,
  renderLiveWorkspace,
  tick,
} from "@/__tests__/components/organizer/support/live";
import {
  rosterActivity,
  activityWith,
  event,
} from "@/__tests__/components/organizer/support/event";

describe("scaled organizer workspace", () => {
  beforeEach(resetServer);

  describe("live sync", () => {
    beforeEach(resetLive);

    afterEach(restoreLive);

    test("loads a new response into every section on its own and keeps the pick", async () => {
      const user = userEvent.setup({ advanceTimers: jest.advanceTimersByTime });
      const { setEvent } = await renderLiveWorkspace();
      await user.click(
        screen.getByRole("button", { name: /choose this time/i }),
      );
      const finalize = document.getElementById("organizer-finalize");
      expect(finalize).toHaveTextContent("Thursday 9:00 AM");
      expect(screen.getByTestId("live-sync")).toHaveTextContent("Live");
      expect(screen.getByTestId("live-sync")).toHaveAttribute(
        "data-updated",
        "no",
      );

      // Ada submits: the digest moves for the event revision, the roster,
      // and the (now recomputing) results.
      const moved = {
        ...rosterActivity,
        submitted: 1,
        changedAt: "2026-08-20T09:00:00Z",
      };
      fetchEventActivity.mockResolvedValue(
        activityWith({
          event: { resultsRevision: 4 },
          results: { status: "refreshing", requestedRevision: 4 },
          roster: moved,
        }),
      );
      fetchRoster.mockResolvedValue({
        participants: [
          {
            id: "roster-1",
            memberId: "member-1",
            name: "Ada Faculty",
            email: "ada@example.com",
            group: "Faculty",
            weight: 0.8,
            included: true,
            submitted: true,
            accountAccess: "temporary",
            canOrganizerEditAvailability: true,
            invitationStatus: "submitted",
            version: 2,
          },
        ],
        pagination: { page: 1, pageSize: 50, total: 1, pages: 1 },
        stats: {
          total: 1,
          submitted: 1,
          notSubmitted: 0,
          included: 1,
          excluded: 0,
          groups: [{ name: "Faculty", count: 1 }],
        },
        activity: moved,
      });
      fetchEventResults.mockResolvedValue({
        status: "refreshing",
        requestedRevision: 4,
        computedRevision: 3,
        generatedAt: "2026-08-20T08:00:00Z",
        results: {
          recommendations: [
            {
              rank: 1,
              label: "Thursday 9:00 AM",
              channel: "inperson",
              suggestedStartsAt: "2026-08-20T09:00:00Z",
              suggestedEndsAt: "2026-08-20T10:00:00Z",
              weightedAvailability: 0.95,
              unweightedAvailability: 0.9,
              fullyAvailableParticipantTotal: 701,
            },
          ],
        },
      });

      await tick();
      await waitFor(() => expect(fetchRoster).toHaveBeenCalledTimes(1));
      expect(fetchEventActivity).toHaveBeenCalledWith(event.code, "token");
      expect(fetchRoster).toHaveBeenCalledWith(
        event.code,
        expect.objectContaining({ page: 1, pageSize: 50 }),
        "token",
      );
      expect(
        await screen.findByText(/Results are updating/),
      ).toBeInTheDocument();
      expect(
        screen.getByText(/· 1 submitted · 0 not submitted ·/),
      ).toBeInTheDocument();
      // Only the revision moved, so the event is patched rather than re-read.
      expect(fetchEvent).not.toHaveBeenCalled();
      expect(setEvent).toHaveBeenCalledWith({ ...event, resultsRevision: 4 });
      // The organizer's pick and the silent nature of the pass both hold.
      expect(finalize).toHaveTextContent("Thursday 9:00 AM");
      expect(
        screen.queryByText("Loading participants…"),
      ).not.toBeInTheDocument();
      await waitFor(() =>
        expect(screen.getByTestId("live-sync")).toHaveAttribute(
          "data-updated",
          "yes",
        ),
      );
      expect(screen.getByTestId("live-sync")).toHaveTextContent("Live");
    });
  });
});
