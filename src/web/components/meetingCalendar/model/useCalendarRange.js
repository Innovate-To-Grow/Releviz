import { useCallback, useId, useMemo, useState } from "react";
import { useCalendarSlots } from "@/components/meetingCalendar/model/useCalendarSlots";
import {
  addDays,
  buildColumns,
  countsNobody,
  defaultView,
  formatRangeLabel,
  groupKind,
  localDateOf,
  pageCount,
  rankedRecommendations,
  weekStartOf,
} from "@/lib/meetingWindows";

export function useCalendarRange({
  event,
  defaultMetric,
  results,
  blockedEditing,
  pickLock,
  selection,
  channel,
  now,
}) {
  const { groups, timeZone, resolver, k } = useCalendarSlots(event);
  const mixed = event?.mode === "mixed";
  const durationMinutes = Number(event?.meetingDurationMinutes) || 0;
  const [metric, setMetric] = useState(defaultMetric);
  const [view, setView] = useState(null);
  const [activeCellIndex, setActiveCellIndex] = useState(null);
  const [hoverIndex, setHoverIndex] = useState(null);

  const kind = groupKind(groups);
  // The same list the Time Table's ranked chips show.
  const recommendations = useMemo(
    () => rankedRecommendations(results),
    [results],
  );
  const painting = Boolean(blockedEditing);
  const paintReadOnly = painting && Boolean(blockedEditing.readOnly);
  const paintHelpId = useId();
  // Picking is off (see `pickLock`); the paint surface has its own lock.
  const pickLocked = Boolean(pickLock) && !painting;
  const pickLockHelpId = useId();
  // Locking (a meeting finalized, here or elsewhere) brings the calendar to
  // the confirmed meeting, from wherever a pick or browsing had taken it.
  const [seenLock, setSeenLock] = useState(Boolean(pickLock));
  if (Boolean(pickLock) !== seenLock) {
    setSeenLock(Boolean(pickLock));
    if (pickLock) {
      setView(null);
      setActiveCellIndex(null);
    }
  }

  const finalMeeting = event?.finalMeeting || null;
  // A locked calendar (painting or not) opens on the confirmed meeting, not
  // on a pick it no longer draws.
  const anchorSelection = pickLock ? null : selection;
  const autoView = useMemo(
    () =>
      defaultView({
        groups,
        selection: anchorSelection,
        finalMeeting,
        recommendations,
        channel,
        now,
        timeZone,
      }),
    [
      groups,
      anchorSelection,
      finalMeeting,
      recommendations,
      channel,
      now,
      timeZone,
    ],
  );
  const effectiveView = view || autoView;

  const columns = useMemo(
    () => buildColumns({ groups, view: effectiveView, resolver }),
    [groups, effectiveView, resolver],
  );
  const totalPages = pageCount(groups);
  const rangeLabel = formatRangeLabel({
    kind,
    view: effectiveView,
    groups,
    columns,
  });

  const maxRows = columns.reduce(
    (largest, column) => Math.max(largest, column.slots.length),
    0,
  );
  const counted = results?.countedResponseTotal;
  const hasSnapshot = Boolean(results?.channels?.[channel]);
  const nobodyCounted = hasSnapshot && countsNobody(results);
  const neutral = !hasSnapshot || nobodyCounted;

  const navigate = useCallback(
    (direction) => {
      if (kind === "weekday") {
        setView({ weekStart: addDays(effectiveView.weekStart, 7 * direction) });
        return;
      }
      const page = Math.max(
        0,
        Math.min(totalPages - 1, (effectiveView.page || 0) + direction),
      );
      setView({ page });
    },
    [kind, effectiveView, totalPages],
  );

  const goToThisWeek = useCallback(() => {
    let today;
    try {
      today = localDateOf(new Date(now ?? Date.now()).toISOString(), timeZone);
    } catch {
      today = new Date(now ?? Date.now()).toISOString().slice(0, 10);
    }
    setView({ weekStart: weekStartOf(today) });
  }, [now, timeZone]);

  return {
    timeZone,
    mixed,
    durationMinutes,
    metric,
    setMetric,
    setView,
    activeCellIndex,
    setActiveCellIndex,
    hoverIndex,
    setHoverIndex,
    groups,
    kind,
    k,
    recommendations,
    painting,
    paintReadOnly,
    paintHelpId,
    pickLocked,
    pickLockHelpId,
    finalMeeting,
    effectiveView,
    columns,
    totalPages,
    rangeLabel,
    maxRows,
    counted,
    neutral,
    hasSnapshot,
    nobodyCounted,
    navigate,
    goToThisWeek,
  };
}
