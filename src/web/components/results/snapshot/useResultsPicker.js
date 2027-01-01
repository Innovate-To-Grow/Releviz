import { useCallback, useMemo, useRef, useState } from "react";
import { useBlockedSlotsDraft } from "@/components/availability/BlockedSlotsEditor";
import { rankedRecommendations } from "@/lib/meetingWindows";
import {
  defaultChannel,
  recommendationKey,
} from "@/components/results/recommendations/scores";
import {
  isFinalized,
  editLockOf,
} from "@/components/results/overview/eventPresentation";
import { useStartableDays } from "@/components/results/otherTimes/useStartableDays";

export function useResultsPicker({ event, getToken, onEventSaved, live }) {
  const { snapshot, now } = live;

  const [channel, setChannel] = useState(() => defaultChannel(event));

  // Recommended times (inside Finalize) are collapsed by default; the
  // calendar outlines them only while the list is open.
  const [rankedOpen, setRankedOpen] = useState(false);
  // Blocked times is closed by default too; while it is open the calendar
  // paints the draft instead of picking, so the draft lives here, next to
  // the calendar, and survives the step closing.
  const [blockedOpen, setBlockedOpen] = useState(false);
  // The recommended chip under the pointer (or focus), by key, so a live
  // re-rank keeps emphasizing the same time's outline on the calendar.
  const [highlightKey, setHighlightKey] = useState(null);
  // Other times (inside Finalize) is closed by default; while it is open the
  // calendar highlights the day it lists and previews the time pointed at.
  const [otherOpen, setOtherOpen] = useState(false);
  const [pickerDay, setPickerDay] = useState(null);
  const [pickerPreview, setPickerPreview] = useState(null);
  // A finalized meeting locks picking until the event is reactivated: the
  // lists leave Finalize and the calendar only shows the confirmed meeting.
  // Finalizing (here or live, from elsewhere) folds the lists away, so
  // reactivating brings them back closed.
  const finalized = isFinalized(event);
  const [seenFinalized, setSeenFinalized] = useState(finalized);
  if (finalized !== seenFinalized) {
    setSeenFinalized(finalized);
    if (finalized) {
      setRankedOpen(false);
      setOtherOpen(false);
      setPickerPreview(null);
      setHighlightKey(null);
    }
  }

  const { locked: editLocked, reason: editLockReason } = editLockOf(event);
  const blockedDraft = useBlockedSlotsDraft(event, {
    getToken,
    onEventSaved,
    locked: editLocked,
    lockReason: editLockReason,
  });

  const calendarRef = useRef(null);

  const results = snapshot.results || null;
  // The API decides how many windows are worth listing (at most ten).
  const recommendations = useMemo(
    () => rankedRecommendations(results),
    [results],
  );
  const highlightRank = useMemo(() => {
    const index = recommendations.findIndex(
      (recommendation, position) =>
        recommendationKey(recommendation, position) === highlightKey,
    );
    return index < 0 ? null : recommendations[index].rank || index + 1;
  }, [recommendations, highlightKey]);
  // Snapshots computed before blocking shipped lack the key; the calendar
  // greys cells from `event.slotGroups` either way, so this is only a note.
  const blockedSlotIndices = Array.isArray(results?.blockedSlotIndices)
    ? results.blockedSlotIndices
    : [];
  const meetingMinutes = event.meetingDurationMinutes || event.slotMinutes;
  const mixed = event.mode === "mixed";
  const activeChannel = mixed ? channel : defaultChannel(event);
  const pickable = useStartableDays(event, now);

  // Close unmounts the bar (and the button that had focus), so focus moves
  // to the step's summary, right under the calendar.
  const closeBlockedTimes = useCallback(() => {
    setBlockedOpen(false);
    window.setTimeout(() => {
      document
        .getElementById("organizer-blocked-times")
        ?.querySelector("summary")
        ?.focus();
    }, 0);
  }, []);

  // The recommended times live inside Finalize, so closing Finalize hides
  // them, and their outlines leave the calendar with them.
  const closeRecommendedWithFinalize = useCallback((finalizeOpen) => {
    if (finalizeOpen) return;
    setRankedOpen(false);
    setOtherOpen(false);
    setPickerPreview(null);
  }, []);

  // A picker in Finalize is open (and blocked times are not being painted):
  // the grid shortens and the calendar pins under the section nav where the
  // screen has room, so what is pointed at or chosen shows on it.
  const picking = (rankedOpen || otherOpen) && !blockedOpen;

  return {
    setChannel,
    rankedOpen,
    setRankedOpen,
    blockedOpen,
    setBlockedOpen,
    highlightKey,
    setHighlightKey,
    otherOpen,
    setOtherOpen,
    pickerDay,
    setPickerDay,
    pickerPreview,
    setPickerPreview,
    finalized,
    blockedDraft,
    calendarRef,
    results,
    recommendations,
    highlightRank,
    blockedSlotIndices,
    meetingMinutes,
    mixed,
    activeChannel,
    pickable,
    closeBlockedTimes,
    closeRecommendedWithFinalize,
    picking,
  };
}
