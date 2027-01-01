import { useEffect, useState } from "react";
import { openEventStream } from "@/lib/api/events";
import {
  LIVE_REFRESH_ACTIVE_PACE,
  LIVE_REFRESH_BACKSTOP_PACE,
  LIVE_REFRESH_IDLE_PACE,
  attachLiveRefreshTriggers,
  createLiveRefreshScheduler,
} from "@/lib/live/liveRefresh";
import { connectLiveStream } from "@/lib/live/liveStream";

export function useWorkspaceStream({ event, requestPass, syncRef, paceRef }) {
  // Whether this tab is visible, read once and then followed through the
  // visibilitychange event; the event stream is only held while it is.
  const [documentVisible, setDocumentVisible] = useState(
    () =>
      typeof document === "undefined" || document.visibilityState === "visible",
  );
  // Whether the server is pushing changes right now, and how many times it
  // has told the workspace to look again (each change, and each time the
  // stream opens, since something may have changed while it was down),
  // which the delivery card reads on rather than polling.
  const [streamConnected, setStreamConnected] = useState(false);
  const [liveVersion, setLiveVersion] = useState(0);

  useEffect(() => {
    const updateVisibility = () =>
      setDocumentVisible(document.visibilityState === "visible");
    document.addEventListener("visibilitychange", updateVisibility);
    return () =>
      document.removeEventListener("visibilitychange", updateVisibility);
  }, []);

  // The push side: one event stream while the tab is visible. The server's
  // ready frame runs a catch-up pass for whatever changed between mount (or
  // a drop) and now, and each changed frame runs a pass; both count up for
  // the delivery card, so a mounted card reads once when the stream opens
  // too. A drop, or a server that declines the stream, hands the pace back
  // to polling until the stream is up again. A hidden tab holds no stream
  // (the poll scheduler skips its turns too); showing it opens a fresh one.
  // The catch-up pass runs on the scheduler in place before the pace flips,
  // or right after the pass in flight when there is one, and the backstop
  // scheduler that replaces it only starts its timer, so the pass is never
  // doubled.
  useEffect(() => {
    if (!documentVisible) return undefined;
    const stream = connectLiveStream({
      open: (signal) => openEventStream(event.code, { signal }),
      onOpen: () => {
        setStreamConnected(true);
        setLiveVersion((version) => version + 1);
        requestPass();
      },
      onChange: () => {
        setLiveVersion((version) => version + 1);
        requestPass();
      },
      onDown: () => setStreamConnected(false),
      onUnavailable: () => setStreamConnected(false),
    });
    return () => {
      stream.close();
      setStreamConnected(false);
    };
  }, [event.code, documentVisible, requestPass]);

  // The poll side, in every lifecycle state. While the stream is up it is
  // only a backstop, a check a minute. Otherwise, while the event is active
  // the digest is polled at the live pace, since a response can arrive at
  // any moment, and at the idle pace when it is not, since only a lifecycle
  // change made in another session (a reactivation, say) is left to notice.
  // A hidden tab skips its turns and catches up the moment it is shown
  // again; the window regaining focus and the network returning check at
  // once too (cheap catch-ups while a stream is still backing off), and
  // working in the page keeps the pace up (so does an edit of the
  // organizer's own, through ``paceRef``). A paused notice left by a failed
  // pass at one pace clears with the first clean pass at the other.
  const active = event.status === "active";
  useEffect(() => {
    const scheduler = createLiveRefreshScheduler({
      check: () => syncRef.current(),
      pace: streamConnected
        ? LIVE_REFRESH_BACKSTOP_PACE
        : active
          ? LIVE_REFRESH_ACTIVE_PACE
          : LIVE_REFRESH_IDLE_PACE,
    });
    paceRef.current = scheduler;
    const detach = attachLiveRefreshTriggers(scheduler);
    scheduler.start();
    return () => {
      detach();
      scheduler.stop();
      paceRef.current = null;
    };
  }, [event.code, active, streamConnected, paceRef, syncRef]);

  return { streamConnected, liveVersion, active };
}
