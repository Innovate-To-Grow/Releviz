/**
 * @jest-environment jsdom
 */

import "@/__tests__/components/organizer/support/workspace-mocks";

import "@testing-library/jest-dom";

import { act, screen, waitFor } from "@testing-library/react";
import { connectLiveStream } from "@/lib/live/liveStream";
import { fetchEventActivity } from "@/lib/api/events";
import {
  resetServer,
  streams,
} from "@/__tests__/components/organizer/support/server";
import {
  resetLive,
  restoreLive,
  renderLiveWorkspace,
  pushFrame,
  tick,
  FASTEST,
  BACKSTOP,
  EASED,
  setTabVisibility,
} from "@/__tests__/components/organizer/support/live";
import { baseActivity } from "@/__tests__/components/organizer/support/event";

describe("scaled organizer workspace", () => {
  beforeEach(resetServer);

  describe("live sync", () => {
    beforeEach(resetLive);

    afterEach(restoreLive);

    test("a change pushed during a pass just before the stream drops gets its pass right after it", async () => {
      await renderLiveWorkspace();
      await pushFrame("onOpen");
      await waitFor(() => expect(fetchEventActivity).toHaveBeenCalledTimes(1));
      // A change's pass waits on the digest ...
      let releaseActivity;
      fetchEventActivity.mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            releaseActivity = resolve;
          }),
      );
      await pushFrame("onChange");
      await waitFor(() => expect(releaseActivity).toBeDefined());
      expect(fetchEventActivity).toHaveBeenCalledTimes(2);
      // ... when another change arrives and the stream ends right behind
      // it, which swaps the backstop scheduler for one at the live pace.
      await act(async () => {
        streams.at(-1).handlers.onChange();
        streams.at(-1).handlers.onDown("ended");
      });
      expect(fetchEventActivity).toHaveBeenCalledTimes(2);
      // The change is read as soon as the running pass is done, not at the
      // new scheduler's first turn, and only once.
      await act(async () => {
        releaseActivity(baseActivity);
      });
      await waitFor(() => expect(fetchEventActivity).toHaveBeenCalledTimes(3));
      await tick(FASTEST);
      expect(fetchEventActivity).toHaveBeenCalledTimes(3);
    });

    test("falls back to the live pace while the stream is down and returns to the backstop when it reopens", async () => {
      await renderLiveWorkspace();
      await pushFrame("onOpen");
      await waitFor(() => expect(fetchEventActivity).toHaveBeenCalledTimes(1));
      // The stream drops: the next check is 3 s out rather than a minute.
      await pushFrame("onDown", "ended");
      await tick(FASTEST - 1);
      expect(fetchEventActivity).toHaveBeenCalledTimes(1);
      await tick(1);
      await waitFor(() => expect(fetchEventActivity).toHaveBeenCalledTimes(2));
      // It reopens: one catch-up pass, then the backstop again.
      await pushFrame("onOpen");
      await waitFor(() => expect(fetchEventActivity).toHaveBeenCalledTimes(3));
      await tick(BACKSTOP - 1);
      expect(fetchEventActivity).toHaveBeenCalledTimes(3);
      await tick(1);
      await waitFor(() => expect(fetchEventActivity).toHaveBeenCalledTimes(4));
      // The server declining the stream hands the pace back the same way.
      await pushFrame("onUnavailable");
      await tick(FASTEST - 1);
      expect(fetchEventActivity).toHaveBeenCalledTimes(4);
      await tick(1);
      await waitFor(() => expect(fetchEventActivity).toHaveBeenCalledTimes(5));
      // A second report of the same state changes nothing: the quiet check
      // eased the pace off, and it stays eased off.
      await pushFrame("onDown", "interrupted");
      await tick(EASED[0] - 1);
      expect(fetchEventActivity).toHaveBeenCalledTimes(5);
      await tick(1);
      await waitFor(() => expect(fetchEventActivity).toHaveBeenCalledTimes(6));
    });

    test("a pushed pass that fails is retried seconds later, not at the backstop a minute on", async () => {
      await renderLiveWorkspace();
      await pushFrame("onOpen");
      await waitFor(() => expect(fetchEventActivity).toHaveBeenCalledTimes(1));
      // A change is pushed while a deploy drains the task that would serve
      // the digest, so its pass fails and the header says so.
      fetchEventActivity.mockRejectedValueOnce(new Error("Bad gateway"));
      await pushFrame("onChange");
      expect(fetchEventActivity).toHaveBeenCalledTimes(2);
      expect(screen.getByTestId("live-sync")).toHaveTextContent(
        "New responses could not be loaded automatically (Bad gateway).",
      );
      // The pass is tried again at the live pace's first backoff, 4.5 s on.
      await tick(EASED[0] - 1);
      expect(fetchEventActivity).toHaveBeenCalledTimes(2);
      await tick(1);
      await waitFor(() => expect(fetchEventActivity).toHaveBeenCalledTimes(3));
      // It gets through, which clears the notice, and the next check is the
      // backstop's a minute on.
      await waitFor(() =>
        expect(screen.getByTestId("live-sync")).toHaveTextContent("Live"),
      );
      await tick(BACKSTOP - 1);
      expect(fetchEventActivity).toHaveBeenCalledTimes(3);
      await tick(1);
      await waitFor(() => expect(fetchEventActivity).toHaveBeenCalledTimes(4));
    });

    test("closes the stream while the tab is hidden and reconnects when it is shown", async () => {
      await renderLiveWorkspace();
      await pushFrame("onOpen");
      await waitFor(() => expect(fetchEventActivity).toHaveBeenCalledTimes(1));
      setTabVisibility("hidden");
      await act(async () => {
        document.dispatchEvent(new Event("visibilitychange"));
      });
      expect(streams[0].close).toHaveBeenCalledTimes(1);
      expect(connectLiveStream).toHaveBeenCalledTimes(1);
      // Nothing is read while hidden, at either pace.
      await tick(BACKSTOP);
      expect(fetchEventActivity).toHaveBeenCalledTimes(1);
      // Shown again: a fresh stream, and the usual catch-up pass at once.
      setTabVisibility("visible");
      await act(async () => {
        document.dispatchEvent(new Event("visibilitychange"));
      });
      expect(connectLiveStream).toHaveBeenCalledTimes(2);
      expect(streams[1].close).not.toHaveBeenCalled();
      await waitFor(() => expect(fetchEventActivity).toHaveBeenCalledTimes(2));
      // Until the fresh stream is open the poll runs at the live pace ...
      await tick(EASED[0]);
      await waitFor(() => expect(fetchEventActivity).toHaveBeenCalledTimes(3));
      // ... and once it is, at the backstop again.
      await pushFrame("onOpen");
      await waitFor(() => expect(fetchEventActivity).toHaveBeenCalledTimes(4));
      await tick(FASTEST * 2);
      expect(fetchEventActivity).toHaveBeenCalledTimes(4);
    });

    test("ignores frames after the workspace is gone", async () => {
      const { unmount } = await renderLiveWorkspace();
      unmount();
      expect(streams[0].close).toHaveBeenCalledTimes(1);
      // Frames that were already on their way when the stream was closed.
      await pushFrame("onOpen");
      await pushFrame("onChange");
      await pushFrame("onDown", "ended");
      await pushFrame("onUnavailable");
      await tick(BACKSTOP);
      expect(fetchEventActivity).not.toHaveBeenCalled();
    });
  });
});
