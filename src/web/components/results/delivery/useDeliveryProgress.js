import { useCallback, useEffect, useRef, useState } from "react";
import {
  LIVE_REFRESH_ACTIVE_PACE,
  LIVE_REFRESH_BACKSTOP_PACE,
  attachLiveRefreshTriggers,
  createLiveRefreshScheduler,
} from "@/lib/live/liveRefresh";
import { fetchDeliveryRequest } from "@/lib/api/events";
import {
  deliveryWaiting,
  deliveryFrom,
  deliveryCounts,
} from "@/components/results/delivery/progress";

export function useDeliveryProgress({
  initialRequest,
  liveVersion,
  getToken,
  onChange,
  pushed,
}) {
  const [request, setRequest] = useState(initialRequest || null);
  const [error, setError] = useState("");
  // { preview, busy, error } while a retry is reviewed; `preview` is null
  // until the server has said what a retry would send.
  const [retryDialog, setRetryDialog] = useState(null);
  const requestId = request?.id;
  const waiting = deliveryWaiting(deliveryFrom(request)) > 0;
  // The run as shown, for a check to compare its read against, and the check
  // itself, both reached through refs so the scheduler outlives re-renders.
  const requestRef = useRef(request);
  const checkRef = useRef(null);
  // The scheduler while one runs, for a pushed change to wake, and the last
  // `liveVersion` the card acted on: a card mounted mid-session starts from
  // the count it was given rather than reading for changes it never saw.
  const schedulerRef = useRef(null);
  const seenVersionRef = useRef(liveVersion);

  useEffect(() => {
    requestRef.current = request;
  }, [request]);

  // One check of the run on the shared live-refresh pace: re-read it and
  // report whether any count moved.
  const check = useCallback(async () => {
    try {
      const token = await getToken();
      const data = await fetchDeliveryRequest(requestId, token);
      const updated = data.deliveryRequest || data.request || data;
      const moved =
        JSON.stringify(deliveryCounts(updated)) !==
        JSON.stringify(deliveryCounts(requestRef.current));
      setRequest(updated);
      onChange?.(updated);
      setError("");
      return moved ? "changed" : "quiet";
    } catch (requestError) {
      setError(requestError.message || "Unable to refresh delivery progress.");
      return "failed";
    }
  }, [getToken, onChange, requestId]);

  useEffect(() => {
    checkRef.current = check;
  }, [check]);

  // While recipients are still waiting, the card keeps itself current. With
  // the server pushing changes it re-reads on each one and only checks once
  // a minute as a backstop; otherwise it polls, quick while the counts move
  // and easing off while they stall. Either way never while the tab is
  // hidden, and at once when the tab is shown again, the window regains
  // focus, or the network returns. Once everyone is sent or failed there is
  // nothing left to read.
  useEffect(() => {
    if (!requestId || !waiting) return undefined;
    const scheduler = createLiveRefreshScheduler({
      check: () => checkRef.current(),
      pace: pushed ? LIVE_REFRESH_BACKSTOP_PACE : LIVE_REFRESH_ACTIVE_PACE,
    });
    schedulerRef.current = scheduler;
    const detach = attachLiveRefreshTriggers(scheduler, { activity: false });
    scheduler.start();
    return () => {
      detach();
      scheduler.stop();
      schedulerRef.current = null;
    };
  }, [requestId, waiting, pushed]);

  // This effect comes after the scheduler's on purpose. When the stream
  // opens, `pushed` and `liveVersion` change in the same render, and effects
  // run in the order they are declared, so the scheduler at the backstop
  // pace is already in place when this wakes it; the wake then reads the run
  // at once rather than a minute on.
  useEffect(() => {
    if (liveVersion === seenVersionRef.current) return;
    seenVersionRef.current = liveVersion;
    schedulerRef.current?.wake();
  }, [liveVersion]);

  return { request, setRequest, error, retryDialog, setRetryDialog, waiting };
}
