import { useCallback } from "react";
import { selectionFromRecommendation } from "@/lib/meetingWindows";

export function useCalendarNavigation({
  picker,
  live,
  onSelect,
  event,
  onChoose,
}) {
  const { blockedOpen, calendarRef, setBlockedOpen, mixed, setChannel } =
    picker;
  const { refreshClock } = live;

  // Other times browses to a day: the calendar shows its week (or page)
  // without moving the grid's tab stop, and says whether it moved. Not while
  // painting: the paint surface stays where the organizer is painting.
  const handleBrowse = useCallback(
    (target) =>
      blockedOpen ? false : Boolean(calendarRef.current?.showWindow(target)),
    [blockedOpen, calendarRef],
  );

  // A time chosen under Other times: selected like a calendar pick and
  // revealed on the calendar (painting would hide it, so painting stops),
  // unless the clock has passed its start since the chips were built; then
  // the chips catch up and it reports false.
  const handlePick = useCallback(
    (picked, revealTarget) => {
      if (Date.parse(picked.startsAt) < Date.now()) {
        refreshClock();
        return false;
      }
      setBlockedOpen(false);
      calendarRef.current?.reveal(revealTarget);
      onSelect?.(picked);
      return true;
    },
    [onSelect, refreshClock, setBlockedOpen, calendarRef],
  );

  const handleChoose = useCallback(
    (recommendation) => {
      // A revealed pick is invisible on the paint surface: leave painting.
      setBlockedOpen(false);
      if (mixed && recommendation.channel) setChannel(recommendation.channel);
      // Reveal the occurrence the workspace will actually select: a stale
      // weekly suggestion moves to its next occurrence, not the suggested
      // week. Reading the clock here is an event, not render.
      const target = selectionFromRecommendation(recommendation, event, {
        now: Date.now(),
      });
      calendarRef.current?.reveal({
        startsAt: target.startsAt,
        slotIndices: recommendation.slotIndices,
        startDayOffset: recommendation.startDayOffset,
        groupKey: recommendation.groupKey,
      });
      onChoose?.(recommendation);
    },
    [event, mixed, onChoose, setBlockedOpen, setChannel, calendarRef],
  );

  return { handleBrowse, handlePick, handleChoose };
}
