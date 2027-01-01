/**
 * @jest-environment jsdom
 */

import "@/__tests__/components/organizer/support/workspace-mocks";

import "@testing-library/jest-dom";

import { act, screen, waitFor } from "@testing-library/react";
import { fetchEventActivity, fetchEventResults } from "@/lib/api/events";
import { fetchRoster } from "@/lib/api/roster";
import { resetServer } from "@/__tests__/components/organizer/support/server";
import {
  resetLive,
  restoreLive,
  renderLiveWorkspace,
  tick,
  setTabVisibility,
  FASTEST,
  EASED,
} from "@/__tests__/components/organizer/support/live";
import {
  baseActivity,
  activityWith,
  rosterActivity,
} from "@/__tests__/components/organizer/support/event";
import { renderView } from "@/__tests__/components/organizer/support/workspace";

describe("scaled organizer workspace", () => {
  beforeEach(resetServer);

  describe("live sync", () => {
    beforeEach(resetLive);

    afterEach(restoreLive);

    test("never overlaps its own passes", async () => {
      await renderLiveWorkspace();
      // A pass still waiting on the digest is not doubled by a catch-up.
      let releaseActivity;
      fetchEventActivity.mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            releaseActivity = resolve;
          }),
      );
      await tick();
      await waitFor(() => expect(releaseActivity).toBeDefined());
      setTabVisibility("visible");
      await act(async () => {
        document.dispatchEvent(new Event("visibilitychange"));
      });
      expect(fetchEventActivity).toHaveBeenCalledTimes(1);
      await act(async () => {
        releaseActivity(baseActivity);
      });
      expect(fetchRoster).not.toHaveBeenCalled();
      // The catch-up it was asked for runs once it is done: exactly one
      // follow-up read of the digest, and the pace continues from that.
      await waitFor(() => expect(fetchEventActivity).toHaveBeenCalledTimes(2));
      await tick(FASTEST);
      expect(fetchEventActivity).toHaveBeenCalledTimes(2);
      await tick(EASED[0]);
      await waitFor(() => expect(fetchEventActivity).toHaveBeenCalledTimes(3));
    });

    test("waits for a section's first load before comparing it", async () => {
      let releaseRoster;
      fetchRoster.mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            releaseRoster = resolve;
          }),
      );
      // Results never land in this test: the panel keeps polling its own
      // initial refreshing state, and there is nothing on screen to compare.
      fetchEventResults.mockImplementation(() => new Promise(() => {}));
      renderView();
      await waitFor(() => expect(releaseRoster).toBeDefined());
      fetchEventActivity.mockResolvedValue(
        activityWith({
          results: { computedRevision: 9 },
          roster: { submitted: 1 },
        }),
      );
      await tick();
      await waitFor(() => expect(fetchEventActivity).toHaveBeenCalledTimes(1));
      // Neither section has anything on screen to compare, so the pass
      // changes nothing and the roster is not re-read on top of its pending
      // first load.
      expect(fetchRoster).toHaveBeenCalledTimes(1);
      expect(screen.getByTestId("live-sync")).toHaveAttribute(
        "data-updated",
        "no",
      );

      await act(async () => {
        releaseRoster({
          participants: [],
          pagination: { page: 1, pageSize: 50, total: 0, pages: 0 },
          stats: { total: 0, submitted: 0, notSubmitted: 0, groups: [] },
          activity: rosterActivity,
        });
      });
      // Once the roster is on screen, the next pass compares and reloads it.
      fetchRoster.mockResolvedValue({
        participants: [],
        pagination: { page: 1, pageSize: 50, total: 0, pages: 0 },
        stats: { total: 1, submitted: 1, notSubmitted: 0, groups: [] },
        activity: { ...rosterActivity, submitted: 1 },
      });
      await tick(EASED[0]);
      await waitFor(() => expect(fetchRoster).toHaveBeenCalledTimes(2));
      await waitFor(() =>
        expect(screen.getByTestId("live-sync")).toHaveAttribute(
          "data-updated",
          "yes",
        ),
      );
    });
  });
});
