/**
 * @jest-environment jsdom
 */

import "@/__tests__/components/organizer/support/workspace-mocks";

import "@testing-library/jest-dom";

import { act, screen, waitFor } from "@testing-library/react";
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
  EASED,
  setTabVisibility,
} from "@/__tests__/components/organizer/support/live";
import {
  baseActivity,
  activityWith,
  event,
} from "@/__tests__/components/organizer/support/event";

describe("scaled organizer workspace", () => {
  beforeEach(resetServer);

  describe("live sync", () => {
    beforeEach(resetLive);

    afterEach(restoreLive);

    test("leaves every section alone while the digest matches what is shown", async () => {
      const { setEvent } = await renderLiveWorkspace();
      await tick();
      await waitFor(() => expect(fetchEventActivity).toHaveBeenCalledTimes(1));
      // A quiet pass eases the pace off, so the next one waits longer.
      await tick(EASED[0]);
      await waitFor(() => expect(fetchEventActivity).toHaveBeenCalledTimes(2));
      expect(fetchEvent).not.toHaveBeenCalled();
      expect(fetchRoster).not.toHaveBeenCalled();
      expect(fetchEventResults).not.toHaveBeenCalled();
      expect(setEvent).not.toHaveBeenCalled();
      expect(screen.getByTestId("live-sync")).toHaveAttribute(
        "data-updated",
        "no",
      );

      // A digest without a revision does not touch the event either.
      fetchEventActivity.mockResolvedValue({
        ...baseActivity,
        event: { version: 2, status: "active" },
      });
      await tick(EASED[1]);
      await waitFor(() => expect(fetchEventActivity).toHaveBeenCalledTimes(3));
      expect(setEvent).not.toHaveBeenCalled();
    });

    test("re-reads the event when it changed in another session and tolerates an event-less reply", async () => {
      const { setEvent } = await renderLiveWorkspace();
      fetchEventActivity.mockResolvedValue(
        activityWith({ event: { version: 3 } }),
      );
      fetchEvent.mockResolvedValueOnce({ event: { ...event, version: 3 } });
      await tick();
      await waitFor(() =>
        expect(setEvent).toHaveBeenCalledWith(
          expect.objectContaining({ code: event.code, version: 3 }),
        ),
      );
      expect(fetchEvent).toHaveBeenCalledWith(event.code, "token");
      expect(fetchRoster).not.toHaveBeenCalled();
      expect(fetchEventResults).not.toHaveBeenCalled();

      setEvent.mockClear();
      fetchEvent.mockResolvedValueOnce({});
      await tick();
      await waitFor(() => expect(fetchEvent).toHaveBeenCalledTimes(2));
      expect(setEvent).not.toHaveBeenCalled();
    });

    test("skips a hidden tab and catches up the moment it is shown again", async () => {
      await renderLiveWorkspace();
      setTabVisibility("hidden");
      await tick();
      await tick();
      expect(fetchEventActivity).not.toHaveBeenCalled();
      // Going hidden (again) is not a trigger.
      await act(async () => {
        document.dispatchEvent(new Event("visibilitychange"));
      });
      expect(fetchEventActivity).not.toHaveBeenCalled();

      setTabVisibility("visible");
      await act(async () => {
        document.dispatchEvent(new Event("visibilitychange"));
      });
      expect(fetchEventActivity).toHaveBeenCalledTimes(1);
      // The pace then continues from the catch-up pass, which found nothing.
      await tick(EASED[0] - 1);
      expect(fetchEventActivity).toHaveBeenCalledTimes(1);
      await tick(1);
      await waitFor(() => expect(fetchEventActivity).toHaveBeenCalledTimes(2));
    });

    test("reports a failed pass in the header and recovers on the next one", async () => {
      await renderLiveWorkspace();
      fetchEventActivity.mockRejectedValueOnce(new Error("offline"));
      await tick();
      await waitFor(() =>
        expect(screen.getByTestId("live-sync")).toHaveTextContent(
          "New responses could not be loaded automatically (offline).",
        ),
      );
      expect(screen.queryByRole("alert")).not.toBeInTheDocument();

      // A section that fails to re-read is reported the same way.
      fetchEventActivity.mockResolvedValueOnce(
        activityWith({ roster: { submitted: 1 } }),
      );
      fetchRoster.mockRejectedValueOnce(new Error(""));
      // A failed pass eases the pace off like a quiet one.
      await tick(EASED[0]);
      await waitFor(() =>
        expect(screen.getByTestId("live-sync")).toHaveTextContent(
          "New responses could not be loaded automatically.",
        ),
      );
      // The roster keeps what it showed; nothing was replaced by an error.
      expect(screen.getByText("Ada Faculty")).toBeInTheDocument();
      expect(screen.queryByRole("alert")).not.toBeInTheDocument();

      // The next clean pass clears the notice even though nothing changed.
      await tick(EASED[1]);
      await waitFor(() =>
        expect(screen.getByTestId("live-sync")).toHaveTextContent("Live"),
      );
      expect(screen.getByTestId("live-sync")).toHaveAttribute(
        "data-updated",
        "no",
      );
    });
  });
});
