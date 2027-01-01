/**
 * @jest-environment jsdom
 */

import "@/__tests__/components/organizer/support/workspace-mocks";

import "@testing-library/jest-dom";

import { render, screen, waitFor } from "@testing-library/react";
import { LIVE_REFRESH_IDLE_PACE } from "@/lib/live/liveRefresh";
import { fetchEvent, fetchEventActivity } from "@/lib/api/events";
import { resetServer } from "@/__tests__/components/organizer/support/server";
import {
  resetLive,
  restoreLive,
  tick,
  FASTEST,
} from "@/__tests__/components/organizer/support/live";
import {
  activityWith,
  event,
} from "@/__tests__/components/organizer/support/event";
import { StatefulWorkspace } from "@/__tests__/components/organizer/support/workspace";

describe("scaled organizer workspace", () => {
  beforeEach(resetServer);

  describe("live sync", () => {
    beforeEach(resetLive);

    afterEach(restoreLive);

    test("notices a reactivation made in another session and switches to the live pace", async () => {
      // The first idle pass fails: a closed event shows no live line, so the
      // paused notice stays out of sight until a clean pass clears it.
      fetchEventActivity
        .mockRejectedValueOnce(new Error("offline"))
        .mockResolvedValue(activityWith({ event: { version: 3 } }));
      render(
        <StatefulWorkspace initialEvent={{ ...event, status: "closed" }} />,
      );
      await screen.findByText("Ada Faculty");
      fetchEventActivity.mockClear();
      fetchEvent.mockClear();
      const { fastestMs } = LIVE_REFRESH_IDLE_PACE;
      await tick(fastestMs);
      await waitFor(() => expect(fetchEventActivity).toHaveBeenCalledTimes(1));
      expect(screen.queryByTestId("live-sync")).not.toBeInTheDocument();
      // The failed pass eases off, so the next one is 22.5 s out. It finds
      // the event at a newer version and re-reads it: the event is active.
      await tick(fastestMs * 1.5);
      await waitFor(() =>
        expect(fetchEvent).toHaveBeenCalledWith(event.code, "token"),
      );
      await waitFor(() =>
        expect(
          screen.getByTestId("organizer-header-event-status"),
        ).toHaveTextContent("active"),
      );
      // The live line is back and clean, and the next check is 3 s out.
      await waitFor(() =>
        expect(screen.getByTestId("live-sync")).toHaveTextContent("Live"),
      );
      expect(screen.getByTestId("live-sync")).toHaveAttribute(
        "data-updated",
        "yes",
      );
      fetchEventActivity.mockClear();
      await tick(FASTEST);
      await waitFor(() => expect(fetchEventActivity).toHaveBeenCalledTimes(1));
    });
  });
});
