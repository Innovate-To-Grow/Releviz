import { useCallback, useMemo, useState } from "react";
import { updateEvent } from "@/lib/api/events";
import { reloadPage } from "@/lib/shared/navigation";
import {
  groupsOf,
  hydrationOf,
  marksMatch,
  serializeMarks,
} from "@/components/blockedTimes/marks";

const CONFLICT_MESSAGE =
  "The event changed in another session. Reload and try again.";

const DISCARDED_MESSAGE =
  "Unsaved blocked-time marks were discarded because the event changed.";

/**
 * The organizer's draft of the slots an event blocks. The Time Table's
 * calendar is the paint surface (it takes `surface` while the Blocked times
 * step is open); this hook owns the marks and saves them through
 * `updateEvent`, and the parent stores the returned event, whose blocks then
 * match the marks.
 *
 * `locked` follows the same rule as "Edit event": a finalized or archived
 * event must be reactivated before its blocks change.
 */
export function useBlockedSlotsDraft(
  event,
  { getToken, onEventSaved, locked = false, lockReason = "" } = {},
) {
  const groups = groupsOf(event);
  const { savedMarks, key: hydrationKey } = useMemo(
    () => hydrationOf(event),
    [event],
  );
  // Unsaved marks survive edits that leave the index space and the stored
  // blocks alone (a name, location or status change bumps `version` too);
  // the fresh version simply flows into the next save. They give way to the
  // stored blocks when the geometry or the blocks change, and on a conflict
  // reload. Adjusting state during render re-hydrates before the stale marks
  // can paint.
  const [reloadCount, setReloadCount] = useState(0);
  const [hydrated, setHydrated] = useState({
    key: hydrationKey,
    reloadCount,
    marks: savedMarks,
  });
  const [marks, setMarks] = useState(savedMarks);
  const [notice, setNotice] = useState("");
  if (hydrated.key !== hydrationKey || hydrated.reloadCount !== reloadCount) {
    // A conflict reload is the organizer's own choice, and the draft's own
    // save stores exactly what was painted; any other change that overwrites
    // marks not yet saved is announced so the loss is not silent.
    const overwritesUnsaved =
      hydrated.reloadCount === reloadCount &&
      !marksMatch(marks, hydrated.marks) &&
      !marksMatch(marks, savedMarks);
    setHydrated({ key: hydrationKey, reloadCount, marks: savedMarks });
    setMarks(savedMarks);
    setNotice(overwritesUnsaved ? DISCARDED_MESSAGE : "");
  }
  const [markValue, setMarkValue] = useState(1);
  const [saving, setSaving] = useState(false);
  const [status, setStatus] = useState("");
  const [failure, setFailure] = useState(null);

  const dirty = !marksMatch(marks, savedMarks);
  const markedCount = marks.filter((value) => value > 0).length;
  const busy = locked || saving;
  const lockTitle = locked ? lockReason : undefined;

  const clearFeedback = useCallback(() => {
    setStatus("");
    setFailure(null);
    setNotice("");
  }, []);

  // Set-to-brush, never toggle: a stroke that crosses a cell twice, or a
  // click that follows the pointerdown, cannot flip it back.
  const paint = useCallback(
    (index) => {
      clearFeedback();
      setMarks((current) => {
        if (Number(current[index]) === markValue) return current;
        const next = [...current];
        next[index] = markValue;
        return next;
      });
    },
    [clearFeedback, markValue],
  );

  const clearAll = useCallback(() => {
    clearFeedback();
    setMarks((current) => current.map(() => 0));
  }, [clearFeedback]);

  const save = async () => {
    setSaving(true);
    clearFeedback();
    try {
      const token = await getToken();
      const result = await updateEvent(
        event.code,
        {
          blockedSlots: serializeMarks(marks, groups),
          expectedVersion: event.version,
        },
        token,
      );
      await onEventSaved?.(result);
      setStatus("Blocked times saved.");
    } catch (requestError) {
      // Blocks are not geometry, so a 409 is only ever a version mismatch;
      // anything else (including an unexpected reset demand) shows as is.
      if (requestError.status === 409 && !requestError.requiresResponseReset) {
        setFailure({
          message: CONFLICT_MESSAGE,
          conflict: true,
          conflictEvent: requestError.event || null,
        });
      } else {
        setFailure({
          message: requestError.message || "Failed to save blocked times.",
          conflict: false,
          conflictEvent: null,
        });
      }
    } finally {
      setSaving(false);
    }
  };

  const reloadLatest = async () => {
    const conflictEvent = failure?.conflictEvent;
    if (!conflictEvent) {
      reloadPage();
      return;
    }
    setFailure(null);
    // The newer event's blocks replace whatever was painted, even when they
    // happen to match the stale ones.
    setReloadCount((current) => current + 1);
    await onEventSaved?.({ event: conflictEvent });
  };

  // What the calendar needs to be the paint surface; one object per change
  // of marks, brush or lock, so the calendar's cells re-render only then.
  const surface = useMemo(
    () => ({ marks, onPaint: paint, readOnly: busy }),
    [marks, paint, busy],
  );

  return {
    marks,
    markValue,
    setMarkValue,
    paint,
    clearAll,
    save,
    reloadLatest,
    dirty,
    markedCount,
    saving,
    busy,
    locked,
    lockReason,
    lockTitle,
    status,
    failure,
    notice,
    surface,
  };
}
