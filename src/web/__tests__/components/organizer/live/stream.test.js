/**
 * @jest-environment jsdom
 */

import "@/__tests__/components/organizer/support/workspace-mocks";

import "@testing-library/jest-dom";

import { act, screen, waitFor } from "@testing-library/react";
import { connectLiveStream } from "@/lib/live/liveStream";
import {
  fetchDeliveryRequest,
  fetchEventActivity,
  openEventStream,
} from "@/lib/api/events";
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
  BACKSTOP,
  FASTEST,
} from "@/__tests__/components/organizer/support/live";
import {
  event,
  baseActivity,
} from "@/__tests__/components/organizer/support/event";

describe("scaled organizer workspace", () => {
  beforeEach(resetServer);

  describe("live sync", () => {
    beforeEach(resetLive);

    afterEach(restoreLive);

    test("opens the event stream while the tab is visible and closes it on unmount", async () => {
      const { unmount } = await renderLiveWorkspace();
      expect(connectLiveStream).toHaveBeenCalledTimes(1);
      // The connection fetches this event's stream with the signal it is
      // handed, so closing can abort the request.
      const { signal } = new AbortController();
      streams[0].handlers.open(signal);
      expect(openEventStream).toHaveBeenCalledWith(event.code, { signal });
      expect(streams[0].close).not.toHaveBeenCalled();
      unmount();
      expect(streams[0].close).toHaveBeenCalledTimes(1);
      expect(connectLiveStream).toHaveBeenCalledTimes(1);
    });

    test("runs one catch-up pass when the stream opens, then only a backstop check a minute later", async () => {
      await renderLiveWorkspace();
      await pushFrame("onOpen");
      await waitFor(() => expect(fetchEventActivity).toHaveBeenCalledTimes(1));
      // The live pace would check again 3 s on; the backstop waits a minute,
      // and a quiet check does not ease it off any further.
      await tick(BACKSTOP - 1);
      expect(fetchEventActivity).toHaveBeenCalledTimes(1);
      await tick(1);
      await waitFor(() => expect(fetchEventActivity).toHaveBeenCalledTimes(2));
      await tick(BACKSTOP - 1);
      expect(fetchEventActivity).toHaveBeenCalledTimes(2);
      await tick(1);
      await waitFor(() => expect(fetchEventActivity).toHaveBeenCalledTimes(3));
      expect(screen.getByTestId("live-sync")).toHaveTextContent("Live");
    });

    test("runs one pass per change frame and coalesces a change that arrives mid-pass", async () => {
      // A delivery run still in progress reads on the same pushed changes.
      window.sessionStorage.setItem(
        `releviz.delivery-request.${event.code}`,
        JSON.stringify({
          id: "stored-delivery",
          operation: "invitation",
          delivery: { total: 5, pending: 1, sent: 4 },
        }),
      );
      fetchDeliveryRequest.mockResolvedValue({
        deliveryRequest: {
          id: "stored-delivery",
          operation: "invitation",
          delivery: { total: 5, pending: 1, sent: 4 },
        },
      });
      await renderLiveWorkspace();
      await screen.findByLabelText("Event delivery progress");
      // The stream opening is one catch-up pass, and one catch-up read of
      // the run.
      await pushFrame("onOpen");
      await waitFor(() => expect(fetchEventActivity).toHaveBeenCalledTimes(1));
      await waitFor(() =>
        expect(fetchDeliveryRequest).toHaveBeenCalledTimes(1),
      );

      // A change: one pass, and the delivery card reads at once too.
      await pushFrame("onChange");
      await waitFor(() => expect(fetchEventActivity).toHaveBeenCalledTimes(2));
      await waitFor(() =>
        expect(fetchDeliveryRequest).toHaveBeenCalledTimes(2),
      );

      // Two more changes arrive while the pass for a third is still waiting
      // on the digest: together they are worth one more pass after it, not
      // two, and not a concurrent one.
      let releaseActivity;
      fetchEventActivity.mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            releaseActivity = resolve;
          }),
      );
      await pushFrame("onChange");
      await waitFor(() => expect(releaseActivity).toBeDefined());
      expect(fetchEventActivity).toHaveBeenCalledTimes(3);
      await pushFrame("onChange");
      await pushFrame("onChange");
      expect(fetchEventActivity).toHaveBeenCalledTimes(3);
      await act(async () => {
        releaseActivity(baseActivity);
      });
      await waitFor(() => expect(fetchEventActivity).toHaveBeenCalledTimes(4));
      // Then nothing until the backstop; the card read on every change.
      await tick(FASTEST * 2);
      expect(fetchEventActivity).toHaveBeenCalledTimes(4);
      expect(fetchDeliveryRequest).toHaveBeenCalledTimes(5);
    });
  });
});
