"use client";

import { useLayoutEffect, useRef } from "react";
import { createHistoryGuard } from "@/components/autosave/history";

const activeGuards = new Set();

export async function flushPendingNavigationWork() {
  for (const guard of activeGuards) {
    if (!guard.hasPending()) continue;
    if (!(await guard.flush())) return false;
  }
  return true;
}

// A popstate handler cannot stop a Back traversal that crosses a document
// boundary: the editor is unloaded before that event can run. While work is
// pending, put a same-document barrier immediately behind the current entry.
// Back reaches that barrier first, giving us time to save before traversing to
// the caller's real destination. Normal link clicks are captured and replayed
// for the same reason.
export default function useAutosaveNavigationGuard({
  hasPending,
  flush,
  pending = false,
}) {
  const hasPendingRef = useRef(hasPending);
  const flushRef = useRef(flush);
  const pendingRef = useRef(pending);
  const armHistoryBarrierRef = useRef(null);
  const bypassNextClickRef = useRef(false);
  const bypassNextPopstateRef = useRef(false);
  const navigationPendingRef = useRef(false);

  useLayoutEffect(() => {
    hasPendingRef.current = hasPending;
    flushRef.current = flush;
    pendingRef.current = pending;
  }, [flush, hasPending, pending]);

  useLayoutEffect(() => {
    const activeGuard = {
      hasPending: () => Boolean(hasPendingRef.current?.()),
      flush: () => flushRef.current?.(),
    };
    activeGuards.add(activeGuard);

    const {
      guardHistoryTraversal,
      armHistoryBarrier,
      normalizingForwardEntry,
    } = createHistoryGuard({
      bypassNextPopstateRef,
      hasPendingRef,
      navigationPendingRef,
      flushRef,
    });

    armHistoryBarrierRef.current = armHistoryBarrier;

    const guardNavigation = (event) => {
      if (bypassNextClickRef.current) {
        bypassNextClickRef.current = false;
        return;
      }
      if (
        event.defaultPrevented ||
        event.button !== 0 ||
        event.metaKey ||
        event.ctrlKey ||
        event.shiftKey ||
        event.altKey ||
        !hasPendingRef.current?.()
      ) {
        return;
      }

      const anchor =
        event.target instanceof Element
          ? event.target.closest("a[href]")
          : null;
      if (
        !anchor ||
        anchor.hasAttribute("download") ||
        (anchor.target && anchor.target !== "_self")
      ) {
        return;
      }

      event.preventDefault();
      event.stopImmediatePropagation();
      if (navigationPendingRef.current) return;
      navigationPendingRef.current = true;

      void Promise.resolve(flushRef.current?.())
        .then((saved) => {
          if (!saved || !anchor.isConnected) return;
          bypassNextClickRef.current = true;
          anchor.click();
        })
        .catch(() => {})
        .finally(() => {
          navigationPendingRef.current = false;
        });
    };

    document.addEventListener("click", guardNavigation, true);
    window.addEventListener("popstate", guardHistoryTraversal, true);
    if (normalizingForwardEntry) window.history.forward();
    if (pendingRef.current) armHistoryBarrier();

    return () => {
      activeGuards.delete(activeGuard);
      document.removeEventListener("click", guardNavigation, true);
      window.removeEventListener("popstate", guardHistoryTraversal, true);
      armHistoryBarrierRef.current = null;
      if (hasPendingRef.current?.()) void flushRef.current?.();
    };
  }, []);

  useLayoutEffect(() => {
    if (pending) armHistoryBarrierRef.current?.();
  }, [pending]);
}
