const HISTORY_BARRIER_KEY = "__relevizAutosaveBarrier";

let historyBarrierSequence = 0;

function stateWithBarrier(state, barrier) {
  return {
    ...(state && typeof state === "object" ? state : {}),
    [HISTORY_BARRIER_KEY]: barrier,
  };
}

function barrierFromState(state) {
  return state?.[HISTORY_BARRIER_KEY] || null;
}

export function createHistoryGuard({
  bypassNextPopstateRef,
  hasPendingRef,
  navigationPendingRef,
  flushRef,
}) {
  let acceptedEntry = {
    state: window.history.state,
    url: window.location.href,
  };
  let barrierId = null;
  let barrierArmed = false;
  let normalizingForwardEntry = false;

  const currentBarrier = barrierFromState(window.history.state);
  if (
    currentBarrier?.url === window.location.href &&
    (currentBarrier.kind === "base" || currentBarrier.kind === "sentinel")
  ) {
    barrierId = currentBarrier.id;
    barrierArmed = true;
    normalizingForwardEntry = currentBarrier.kind === "base";
  }

  const armHistoryBarrier = () => {
    if (barrierArmed) return;
    const url = window.location.href;
    barrierId = `autosave-${++historyBarrierSequence}`;
    const baseBarrier = { id: barrierId, kind: "base", url };
    const sentinelBarrier = { id: barrierId, kind: "sentinel", url };
    window.history.replaceState(
      stateWithBarrier(window.history.state, baseBarrier),
      "",
      url,
    );
    window.history.pushState(
      stateWithBarrier(window.history.state, sentinelBarrier),
      "",
      url,
    );
    acceptedEntry = {
      state: window.history.state,
      url,
    };
    barrierArmed = true;
  };

  const acceptHistoryEntry = (event) => {
    acceptedEntry = {
      state: event.state,
      url: window.location.href,
    };
    const acceptedBarrier = barrierFromState(event.state);
    if (acceptedBarrier?.id !== barrierId) {
      barrierId = null;
      barrierArmed = false;
    }
  };

  const guardHistoryTraversal = (event) => {
    const targetBarrier = barrierFromState(event.state);
    const isBarrierBase =
      barrierArmed &&
      targetBarrier?.id === barrierId &&
      targetBarrier.kind === "base";
    const isBarrierSentinel =
      barrierArmed &&
      targetBarrier?.id === barrierId &&
      targetBarrier.kind === "sentinel";

    if (normalizingForwardEntry && isBarrierSentinel) {
      event.preventDefault();
      event.stopImmediatePropagation();
      normalizingForwardEntry = false;
      acceptedEntry = {
        state: event.state,
        url: window.location.href,
      };
      return;
    }

    if (bypassNextPopstateRef.current) {
      bypassNextPopstateRef.current = false;
      acceptHistoryEntry(event);
      return;
    }

    if (!hasPendingRef.current?.()) {
      if (isBarrierBase) {
        event.preventDefault();
        event.stopImmediatePropagation();
        bypassNextPopstateRef.current = true;
        window.history.back();
        return;
      }
      acceptHistoryEntry(event);
      return;
    }

    // popstate is emitted after a same-document traversal. Restore the
    // accepted entry synchronously, save there, then skip both halves of our
    // barrier when the original action was Back through the base entry.
    event.preventDefault();
    event.stopImmediatePropagation();
    try {
      window.history.pushState(acceptedEntry.state, "", acceptedEntry.url);
    } catch {
      return;
    }

    if (navigationPendingRef.current) return;
    navigationPendingRef.current = true;

    void Promise.resolve(flushRef.current?.())
      .then((saved) => {
        if (!saved) return;
        bypassNextPopstateRef.current = true;
        window.history.go(isBarrierBase ? -2 : -1);
      })
      .catch(() => {})
      .finally(() => {
        navigationPendingRef.current = false;
      });
  };

  return { guardHistoryTraversal, armHistoryBarrier, normalizingForwardEntry };
}
