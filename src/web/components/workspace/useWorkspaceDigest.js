import { useCallback, useEffect, useRef, useState } from "react";
import { fetchEvent, fetchEventActivity } from "@/lib/api/events";

// Live sync: while this tab is visible, the workspace holds one event stream
// open and the server pushes a note whenever something about the event was
// written (see lib/liveStream). Each note runs a pass that reads a small
// activity digest and silently re-reads only the sections whose digest
// moved, so new responses, invitation opens, and edits from another session
// appear on their own, without touching what the organizer is doing (a pick,
// a row draft, an open drawer). There is nothing to press and nothing to
// switch off. The same pass also runs on a timer as the fallback: once a
// minute as a backstop while the stream is up, and on an adaptive pace (see
// lib/liveRefresh) while it is down or the server does not offer it: quick
// while things change or the organizer is active, easing off while the
// workspace is quiet, and slower still while the event is not collecting
// responses, when the only thing left to notice is a lifecycle change made
// in another session.
const EVENT_DIGEST_KEYS = ["version", "status"];

const RESULTS_DIGEST_KEYS = [
  "status",
  "requestedRevision",
  "computedRevision",
  "generatedAt",
];

const ROSTER_DIGEST_KEYS = ["total", "submitted", "changedAt"];

function digestMoved(next, shown, keys) {
  return keys.some((key) => (next?.[key] ?? null) !== (shown?.[key] ?? null));
}

export function useWorkspaceDigest({ event, getToken, setEvent }) {
  const [liveSync, setLiveSync] = useState({ error: "", updatedAt: null });

  const syncInFlight = useRef(false);
  // Whether a pass was asked for while one was already running, so that
  // what it was asked for is read once the running one is done.
  const syncRerun = useRef(false);
  // The live-sync scheduler, so the organizer's own actions can keep its
  // pace up.
  const paceRef = useRef(null);
  const eventRef = useRef(event);
  const rosterRef = useRef(null);
  const resultsRef = useRef(null);

  useEffect(() => {
    eventRef.current = event;
  }, [event]);

  // One live-sync pass: compare the server's digest with what each section
  // shows and re-read only what moved. A pass still running is never
  // doubled; it is followed by one more instead, so a change pushed while it
  // ran is not lost. Resolves to the pass's outcome, which sets the pace of
  // the next one.
  const syncWorkspace = useCallback(async () => {
    if (syncInFlight.current) {
      syncRerun.current = true;
      return "skipped";
    }
    syncInFlight.current = true;
    try {
      const token = await getToken();
      const activity = await fetchEventActivity(event.code, token);
      const shownEvent = eventRef.current;
      const tasks = [];
      let changed = false;
      if (digestMoved(activity.event, shownEvent, EVENT_DIGEST_KEYS)) {
        tasks.push(
          fetchEvent(event.code, token).then((data) => {
            if (data?.event) setEvent(data.event);
          }),
        );
      } else if (
        activity.event?.resultsRevision != null &&
        activity.event.resultsRevision !== shownEvent.resultsRevision
      ) {
        // Only the result revision advanced (a response arrived); every
        // other event field is unchanged, so no full re-read is needed.
        setEvent({
          ...shownEvent,
          resultsRevision: activity.event.resultsRevision,
        });
        changed = true;
      }
      const shownRoster = rosterRef.current?.activity();
      if (
        shownRoster &&
        digestMoved(activity.roster, shownRoster, ROSTER_DIGEST_KEYS)
      ) {
        tasks.push(rosterRef.current.refresh(token, { silent: true }));
      }
      const shownResults = resultsRef.current?.activity();
      if (
        shownResults &&
        digestMoved(activity.results, shownResults, RESULTS_DIGEST_KEYS)
      ) {
        tasks.push(resultsRef.current.refresh(token, { silent: true }));
      }
      if (tasks.length) {
        const settled = await Promise.allSettled(tasks);
        const failure = settled.find((result) => result.status === "rejected");
        if (failure) throw failure.reason;
        changed = true;
      }
      setLiveSync((current) =>
        changed
          ? { error: "", updatedAt: Date.now() }
          : current.error
            ? { ...current, error: "" }
            : current,
      );
      return changed ? "changed" : "quiet";
    } catch (requestError) {
      const detail = requestError?.message ? ` (${requestError.message})` : "";
      setLiveSync((current) => ({
        ...current,
        error: `New responses could not be loaded automatically${detail}.`,
      }));
      return "failed";
    } finally {
      syncInFlight.current = false;
      // A pass asked for while this one ran (by a pushed frame, or by a newer
      // scheduler while this pass of the one it replaced was still going) is
      // run by whichever scheduler is current now, since the one that ran
      // this pass may have been stopped meanwhile.
      if (syncRerun.current) {
        syncRerun.current = false;
        paceRef.current?.wake();
      }
    }
  }, [event.code, getToken, setEvent]);

  const syncRef = useRef(syncWorkspace);
  useEffect(() => {
    syncRef.current = syncWorkspace;
  }, [syncWorkspace]);

  // Asks for a pass on the server's behalf. While a pass is in flight the
  // request waits for its end, which wakes whichever scheduler is current
  // by then. Waking the scheduler at once would only mark it to follow up,
  // and the stream opening or dropping swaps it for one at the other pace,
  // which wipes that mark and would lose the pass.
  const requestPass = useCallback(() => {
    if (syncInFlight.current) syncRerun.current = true;
    else paceRef.current?.wake();
  }, []);

  return { liveSync, paceRef, rosterRef, resultsRef, syncRef, requestPass };
}
