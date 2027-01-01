import {
  useCallback,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from "react";
import { fetchEventResults } from "@/lib/api/events";

function resultEnvelope(data) {
  if (!data) return { status: "refreshing", results: null };
  if (data.status) return data;
  return {
    status: "fresh",
    requestedRevision: data.results?.revision,
    computedRevision: data.results?.revision,
    generatedAt: data.results?.generatedAt,
    results: data.results || null,
  };
}

export function useLiveSnapshot({
  getToken,
  event,
  forwardedRef,
  invalidationKey,
  pushed,
}) {
  const [snapshot, setSnapshot] = useState({
    status: "refreshing",
    results: null,
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [sectionVisible, setSectionVisible] = useState(false);
  const [documentVisible, setDocumentVisible] = useState(
    () =>
      typeof document === "undefined" || document.visibilityState === "visible",
  );

  const [now, setNow] = useState(() => Date.now());

  const sectionRef = useRef(null);

  // The freshness of the snapshot on screen, for the workspace's live sync to
  // compare against its activity poll. Null until the first successful load.
  const shownRef = useRef(null);

  // A silent load (the workspace's live sync) swaps the snapshot in place:
  // no loading hint, and a failure is reported to the caller, not the panel.
  const load = useCallback(
    async (providedToken, { throwOnError = false, silent = false } = {}) => {
      if (!silent) setLoading(true);
      try {
        const token =
          providedToken === undefined ? await getToken() : providedToken;
        const data = await fetchEventResults(event.code, token);
        const envelope = resultEnvelope(data);
        shownRef.current = {
          status: envelope.status,
          requestedRevision: envelope.requestedRevision ?? null,
          computedRevision: envelope.computedRevision ?? null,
          generatedAt: envelope.generatedAt ?? null,
        };
        setSnapshot(envelope);
        setNow(Date.now());
        setError("");
        return data;
      } catch (requestError) {
        if (!silent)
          setError(requestError.message || "Unable to load results.");
        if (throwOnError) throw requestError;
        return null;
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [event.code, getToken],
  );

  useImperativeHandle(
    forwardedRef,
    () => ({
      refresh: (token, { silent = false } = {}) =>
        load(token, { throwOnError: true, silent }),
      activity: () => shownRef.current,
    }),
    [load],
  );

  useEffect(() => {
    const timer = setTimeout(load, 0);
    return () => clearTimeout(timer);
  }, [invalidationKey, load]);

  // The calendar and Other times judge which times have passed by `now`:
  // keep it current, once a minute, while the Time Table is on screen.
  const refreshClock = useCallback(() => setNow(Date.now()), []);
  useEffect(() => {
    if (!sectionVisible || !documentVisible) return undefined;
    const timer = setInterval(refreshClock, 60_000);
    return () => clearInterval(timer);
  }, [documentVisible, refreshClock, sectionVisible]);

  useEffect(() => {
    const section = sectionRef.current;
    if (!section || typeof IntersectionObserver === "undefined") {
      setSectionVisible(true);
      return undefined;
    }
    const observer = new IntersectionObserver(
      ([entry]) => setSectionVisible(entry.isIntersecting),
      { threshold: 0.01 },
    );
    observer.observe(section);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (typeof document === "undefined") return undefined;
    const updateVisibility = () =>
      setDocumentVisible(document.visibilityState === "visible");
    updateVisibility();
    document.addEventListener("visibilitychange", updateVisibility);
    return () =>
      document.removeEventListener("visibilitychange", updateVisibility);
  }, []);

  // A snapshot still being computed is re-read every couple of seconds
  // while it is in view, unless the server pushes changes to the workspace
  // (`pushed`): its digest pass then reloads the snapshot the moment the
  // worker publishes it. A panel whose last load failed polls as before
  // until one succeeds, though: the digest pass skips a panel that has never
  // shown a snapshot, and reloads one only once the snapshot moves again.
  useEffect(() => {
    if (
      (pushed && !error) ||
      snapshot.status !== "refreshing" ||
      !sectionVisible ||
      !documentVisible
    )
      return undefined;
    const timer = setInterval(load, 2000);
    return () => clearInterval(timer);
  }, [documentVisible, error, load, pushed, sectionVisible, snapshot.status]);

  return { snapshot, loading, now, sectionRef, refreshClock, error };
}
