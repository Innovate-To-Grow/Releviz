/**
 * @jest-environment jsdom
 */

import "@/__tests__/components/organizer/support/workspace-mocks";

import "@testing-library/jest-dom";

import { act, screen, waitFor } from "@testing-library/react";
import { LIVE_REFRESH_IDLE_PACE } from "@/lib/live/liveRefresh";
import { fetchEvent, fetchEventActivity } from "@/lib/api/events";
import { resetServer } from "@/__tests__/components/organizer/support/server";
import {
  resetLive,
  restoreLive,
  renderLiveWorkspace,
  tick,
  EASED,
  FASTEST,
} from "@/__tests__/components/organizer/support/live";
import {
  activityWith,
  event,
} from "@/__tests__/components/organizer/support/event";
import { renderView } from "@/__tests__/components/organizer/support/workspace";

describe("scaled organizer workspace", () => {
  beforeEach(resetServer);

  describe("live sync", () => {
    beforeEach(resetLive);

    afterEach(restoreLive);

    test("eases off while nothing changes and snaps back when a response arrives", async () => {
      await renderLiveWorkspace();
      await tick();
      await waitFor(() => expect(fetchEventActivity).toHaveBeenCalledTimes(1));
      // Each quiet pass waits longer for the next, down to the slowest pace.
      for (const [index, wait] of EASED.entries()) {
        await tick(wait - 1);
        expect(fetchEventActivity).toHaveBeenCalledTimes(index + 1);
        await tick(1);
        await waitFor(() =>
          expect(fetchEventActivity).toHaveBeenCalledTimes(index + 2),
        );
      }
      await tick(EASED.at(-1));
      await waitFor(() =>
        expect(fetchEventActivity).toHaveBeenCalledTimes(EASED.length + 2),
      );

      // A response arrives: the pass that loads it brings the next one close
      // behind it again.
      fetchEventActivity.mockResolvedValue(
        activityWith({ event: { resultsRevision: 4 } }),
      );
      await tick(EASED.at(-1));
      await waitFor(() =>
        expect(fetchEventActivity).toHaveBeenCalledTimes(EASED.length + 3),
      );
      await tick(FASTEST - 1);
      expect(fetchEventActivity).toHaveBeenCalledTimes(EASED.length + 3);
      await tick(1);
      await waitFor(() =>
        expect(fetchEventActivity).toHaveBeenCalledTimes(EASED.length + 4),
      );
    });

    test("checks at once when the window regains focus or the network returns", async () => {
      await renderLiveWorkspace();
      await act(async () => {
        window.dispatchEvent(new Event("focus"));
      });
      await waitFor(() => expect(fetchEventActivity).toHaveBeenCalledTimes(1));
      await act(async () => {
        window.dispatchEvent(new Event("online"));
      });
      await waitFor(() => expect(fetchEventActivity).toHaveBeenCalledTimes(2));
      // The pace restarts from the catch-up pass, which found nothing.
      await tick(EASED[0] - 1);
      expect(fetchEventActivity).toHaveBeenCalledTimes(2);
      await tick(1);
      await waitFor(() => expect(fetchEventActivity).toHaveBeenCalledTimes(3));
    });

    test("keeps the pace up while the organizer is working in the page", async () => {
      await renderLiveWorkspace();
      await tick();
      await tick(EASED[0]);
      await waitFor(() => expect(fetchEventActivity).toHaveBeenCalledTimes(2));
      // The next pass is 6.75 s out; a click pulls it in to the fastest pace.
      await tick(1000);
      await act(async () => {
        document.dispatchEvent(new Event("pointerdown", { bubbles: true }));
      });
      await tick(FASTEST - 1);
      expect(fetchEventActivity).toHaveBeenCalledTimes(2);
      await tick(1);
      await waitFor(() => expect(fetchEventActivity).toHaveBeenCalledTimes(3));
      // A pass already close by keeps its slot, but the pace after it
      // restarts from the fastest: 4.5 s rather than 6.75 s.
      await tick(2000);
      await act(async () => {
        document.dispatchEvent(new Event("keydown", { bubbles: true }));
      });
      await tick(EASED[0] - 2000 - 1);
      expect(fetchEventActivity).toHaveBeenCalledTimes(3);
      await tick(1);
      await waitFor(() => expect(fetchEventActivity).toHaveBeenCalledTimes(4));
      await tick(EASED[0] - 1);
      expect(fetchEventActivity).toHaveBeenCalledTimes(4);
      await tick(1);
      await waitFor(() => expect(fetchEventActivity).toHaveBeenCalledTimes(5));
    });

    test("polls a closed event at the idle pace, with no live line", async () => {
      fetchEventActivity.mockResolvedValue(
        activityWith({ event: { status: "closed" } }),
      );
      renderView(jest.fn(), { ...event, status: "closed" });
      await screen.findByText("Ada Faculty");
      fetchEventActivity.mockClear();
      fetchEvent.mockClear();
      expect(screen.queryByTestId("live-sync")).not.toBeInTheDocument();
      // Responses cannot arrive, so the first check waits 15 s rather than
      // 3 s, and each quiet one waits half again as long, up to a minute.
      const { fastestMs } = LIVE_REFRESH_IDLE_PACE;
      await tick(FASTEST * 2);
      expect(fetchEventActivity).not.toHaveBeenCalled();
      await tick(fastestMs - FASTEST * 2);
      await waitFor(() => expect(fetchEventActivity).toHaveBeenCalledTimes(1));
      await tick(fastestMs * 1.5 - 1);
      expect(fetchEventActivity).toHaveBeenCalledTimes(1);
      await tick(1);
      await waitFor(() => expect(fetchEventActivity).toHaveBeenCalledTimes(2));
      expect(fetchEvent).not.toHaveBeenCalled();
      expect(screen.queryByTestId("live-sync")).not.toBeInTheDocument();
    });
  });
});
