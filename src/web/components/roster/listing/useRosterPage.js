import {
  useCallback,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from "react";
import { fetchRoster } from "@/lib/api/roster";

const EMPTY_STATS = { total: 0, submitted: 0, notSubmitted: 0, groups: [] };

const EMPTY_PAGINATION = { page: 1, pageSize: 50, total: 0, pages: 1 };

export function useRosterPage({
  getToken,
  event,
  query,
  access,
  onDeliveryRequestChange,
  forwardedRef,
}) {
  const { page, pageSize, filters, setPage, showFailedInvitations } = query;
  const { setNow } = access;

  const [participants, setParticipants] = useState([]);
  const [pagination, setPagination] = useState(EMPTY_PAGINATION);
  const [stats, setStats] = useState(EMPTY_STATS);
  // Whole-list counts (never filtered) for the summary line, the banners
  // and the Email menu; null until a listing carries them.
  const [overall, setOverall] = useState(null);

  const [loading, setLoading] = useState(true);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState("");
  // Whether the organizer answers as a participant too; null until loaded.
  const [organizerOnRoster, setOrganizerOnRoster] = useState(null);

  const requestNumber = useRef(0);
  // The whole-roster digest the last listing carried, for the workspace's
  // live sync to compare against its activity poll. Null until loaded.
  const activityRef = useRef(null);
  const participantsRef = useRef(participants);
  const statsRef = useRef(stats);

  // Counts the group stats this session took from its own changes. A
  // listing requested before one of them carries older groups, so it keeps
  // the groups on screen, as a reload never moves a row backwards either.
  const groupsEpochRef = useRef(0);

  useEffect(() => {
    participantsRef.current = participants;
  }, [participants]);

  useEffect(() => {
    statsRef.current = stats;
  }, [stats]);

  // Group stats a change of this session returned: newer than any listing
  // already in flight.
  const applyGroupStats = useCallback((groups) => {
    groupsEpochRef.current += 1;
    setStats((current) => ({ ...current, groups }));
  }, []);

  // A silent load (the workspace's live sync) swaps the page in place: the
  // table stays mounted so focus, selection, open panels and drafts
  // survive, and a failure is reported to the caller instead of the panel.
  const loadRoster = useCallback(
    async (providedToken, { throwOnError = false, silent = false } = {}) => {
      const currentRequest = ++requestNumber.current;
      const groupsEpoch = groupsEpochRef.current;
      if (!silent) {
        setLoading(true);
        setError("");
      }
      try {
        const token =
          providedToken === undefined ? await getToken() : providedToken;
        const data = await fetchRoster(
          event.code,
          { page, pageSize, ...filters },
          token,
        );
        if (currentRequest !== requestNumber.current) return null;
        activityRef.current = data.activity || null;
        // A row this session already holds at a newer version (a change that
        // landed while the listing was in flight) keeps its values: a reload
        // never moves a row backwards.
        const previous = participantsRef.current;
        const nextParticipants = (data.participants || []).map((loaded) => {
          const held = previous.find((candidate) => candidate.id === loaded.id);
          return held && Number(held.version) > Number(loaded.version)
            ? held
            : loaded;
        });
        participantsRef.current = nextParticipants;
        setParticipants(nextParticipants);
        const nextPagination = data.pagination || {
          page,
          pageSize,
          total: 0,
          pages: 1,
        };
        setPagination(nextPagination);
        const loadedStats = data.stats || EMPTY_STATS;
        setStats(
          groupsEpoch === groupsEpochRef.current
            ? loadedStats
            : (current) => ({ ...loadedStats, groups: current.groups }),
        );
        setOverall(data.overall || null);
        if (typeof data.organizerOnRoster === "boolean")
          setOrganizerOnRoster(data.organizerOnRoster);
        setLoaded(true);
        setError("");
        setNow(Date.now());
        // A page past the end (people removed elsewhere) falls back to the
        // last one, which the page change reloads.
        const pages = Number(nextPagination.pages || 0);
        if (pages > 0 && page > pages) setPage(pages);
        const recoveredDelivery =
          data.latestDeliveryRequest ||
          data.deliveryRequest ||
          data.deliveryRequests?.[0];
        if (recoveredDelivery) onDeliveryRequestChange?.(recoveredDelivery);
        return data;
      } catch (requestError) {
        if (!silent && currentRequest === requestNumber.current) {
          setError(
            requestError.message || "Unable to load the participant list.",
          );
        }
        if (throwOnError) throw requestError;
        return null;
      } finally {
        if (currentRequest === requestNumber.current) setLoading(false);
      }
    },
    [
      event.code,
      filters,
      getToken,
      onDeliveryRequestChange,
      page,
      pageSize,
      setNow,
      setPage,
    ],
  );

  useImperativeHandle(
    forwardedRef,
    () => ({
      refresh: (token, { silent = false } = {}) =>
        loadRoster(token, { throwOnError: true, silent }),
      activity: () => activityRef.current,
      showFailedInvitations,
    }),
    [loadRoster, showFailedInvitations],
  );

  useEffect(() => {
    const timer = setTimeout(loadRoster, 0);
    return () => clearTimeout(timer);
  }, [loadRoster]);

  return {
    participants,
    setParticipants,
    pagination,
    stats,
    overall,
    loading,
    loaded,
    error,
    organizerOnRoster,
    participantsRef,
    statsRef,
    applyGroupStats,
    loadRoster,
  };
}
