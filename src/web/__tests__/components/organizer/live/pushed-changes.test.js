/**
 * @jest-environment jsdom
 */

import "@/__tests__/components/organizer/support/workspace-mocks";

import "@testing-library/jest-dom";

import { act, screen, waitFor } from "@testing-library/react";
import { fetchDeliveryRequest, fetchEventActivity } from "@/lib/api/events";
import { resetServer } from "@/__tests__/components/organizer/support/server";
import {
  resetLive,
  restoreLive,
  renderLiveWorkspace,
  pushFrame,
  tick,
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

    test("a delivery run in progress is read at once whenever the stream opens", async () => {
      // A run restored on page load may have moved while the page was away,
      // and one may move while the stream is down: the card catches up the
      // moment the stream is up rather than at the backstop a minute on.
      window.sessionStorage.setItem(
        `releviz.delivery-request.${event.code}`,
        JSON.stringify({
          id: "stored-delivery",
          operation: "invitation",
          delivery: { total: 5, pending: 3, sent: 2 },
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
      const card = await screen.findByLabelText("Event delivery progress");
      expect(card).toHaveTextContent("2 sent");
      await pushFrame("onOpen");
      await waitFor(() => expect(card).toHaveTextContent("4 sent"));
      expect(fetchDeliveryRequest).toHaveBeenCalledTimes(1);

      // The stream drops and the last emails go out before it is back.
      fetchDeliveryRequest.mockResolvedValue({
        deliveryRequest: {
          id: "stored-delivery",
          operation: "invitation",
          delivery: { total: 5, sent: 5 },
        },
      });
      await pushFrame("onDown", "ended");
      await pushFrame("onOpen");
      await waitFor(() => expect(card).toHaveTextContent("5 sent"));
      expect(fetchDeliveryRequest).toHaveBeenCalledTimes(2);
      expect(card).toHaveTextContent("Complete");
    });

    test("a change pushed during a trigger pass still gets its own pass", async () => {
      await renderLiveWorkspace();
      // The window regains focus while the stream is still opening, and the
      // catch-up pass waits on the digest ...
      let releaseActivity;
      fetchEventActivity.mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            releaseActivity = resolve;
          }),
      );
      await act(async () => {
        window.dispatchEvent(new Event("focus"));
      });
      await waitFor(() => expect(releaseActivity).toBeDefined());
      // ... the stream opens meanwhile, which hands the pace to a fresh
      // backstop scheduler, and a change is pushed: the pass it asks for
      // finds the first one still running and is put off ...
      await pushFrame("onOpen");
      await pushFrame("onChange");
      expect(fetchEventActivity).toHaveBeenCalledTimes(1);
      // ... until that one is done, and then runs exactly once.
      await act(async () => {
        releaseActivity(baseActivity);
      });
      await waitFor(() => expect(fetchEventActivity).toHaveBeenCalledTimes(2));
      await tick(FASTEST * 2);
      expect(fetchEventActivity).toHaveBeenCalledTimes(2);
    });

    test("a wake that reaches a new scheduler during the old one's pass runs right after it", async () => {
      await renderLiveWorkspace();
      await pushFrame("onOpen");
      await waitFor(() => expect(fetchEventActivity).toHaveBeenCalledTimes(1));
      // The window regains focus, and that pass waits on the digest ...
      let releaseActivity;
      fetchEventActivity.mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            releaseActivity = resolve;
          }),
      );
      await act(async () => {
        window.dispatchEvent(new Event("focus"));
      });
      await waitFor(() => expect(releaseActivity).toBeDefined());
      // ... when the stream drops, which hands the pace to a fresh
      // live-pace scheduler, and the network returning wakes that one: its
      // pass finds the first one still running and is put off ...
      await pushFrame("onDown", "interrupted");
      await act(async () => {
        window.dispatchEvent(new Event("online"));
      });
      expect(fetchEventActivity).toHaveBeenCalledTimes(2);
      // ... until that one is done, and then runs exactly once.
      await act(async () => {
        releaseActivity(baseActivity);
      });
      await waitFor(() => expect(fetchEventActivity).toHaveBeenCalledTimes(3));
      await tick(FASTEST);
      expect(fetchEventActivity).toHaveBeenCalledTimes(3);
    });

    test("a stream that opens during a poll pass gets its catch-up pass right after it", async () => {
      await renderLiveWorkspace();
      // A poll pass waits on the digest ...
      let releaseActivity;
      fetchEventActivity.mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            releaseActivity = resolve;
          }),
      );
      await tick(FASTEST);
      await waitFor(() => expect(releaseActivity).toBeDefined());
      // ... when the stream opens. The pass was reading before the server
      // started listening, so a write in between is only caught by the
      // catch-up pass, which must survive the poll scheduler being swapped
      // for the backstop one while it waits.
      await pushFrame("onOpen");
      expect(fetchEventActivity).toHaveBeenCalledTimes(1);
      await act(async () => {
        releaseActivity(baseActivity);
      });
      await waitFor(() => expect(fetchEventActivity).toHaveBeenCalledTimes(2));
      // Exactly one, and then the backstop.
      await tick(FASTEST * 2);
      expect(fetchEventActivity).toHaveBeenCalledTimes(2);
    });
  });
});
