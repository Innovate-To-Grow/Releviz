import { useEffect, useState } from "react";
import { previewFinalMeeting } from "@/lib/api/events";

export function useAttendanceReview({
  event,
  selection,
  getToken,
  canFinalize,
  finalized,
}) {
  // The attendance for the picked time: read as soon as it is picked, and
  // again when the results move on or the organizer asks. `key` says which
  // request an outcome answers, so a reply (or a failure) for a time or a
  // revision of the results that has since gone is never shown as current.
  const [attendance, setAttendance] = useState(null);
  const [attendanceFailure, setAttendanceFailure] = useState(null);
  const [retries, setRetries] = useState(0);
  const code = event.code;
  const { startsAt, endsAt, channel } = selection || {};
  const reviewable = canFinalize && !finalized && Boolean(startsAt && endsAt);
  const attendanceKey = `${channel}|${startsAt}|${endsAt}|${event.resultsRevision ?? ""}|${retries}`;
  const attendanceReady = attendance?.key === attendanceKey;
  const attendanceError =
    attendanceFailure?.key === attendanceKey ? attendanceFailure.message : "";
  const reviewing = reviewable && !attendanceReady && !attendanceError;

  useEffect(() => {
    if (!reviewable || attendanceReady || attendanceError) return undefined;
    let stale = false;
    const timer = setTimeout(async () => {
      try {
        const token = await getToken();
        const data = await previewFinalMeeting(
          code,
          { startsAt, endsAt, channel },
          token,
        );
        if (stale) return;
        setAttendance({
          key: attendanceKey,
          review: data?.attendance || data?.finalMeeting?.attendance || null,
        });
      } catch (requestError) {
        if (stale) return;
        setAttendanceFailure({
          key: attendanceKey,
          message:
            requestError.message || "Unable to review this meeting time.",
        });
      }
    }, 0);
    return () => {
      stale = true;
      clearTimeout(timer);
    };
  }, [
    reviewable,
    attendanceReady,
    attendanceError,
    attendanceKey,
    getToken,
    code,
    startsAt,
    endsAt,
    channel,
  ]);

  return {
    reviewable,
    attendanceReady,
    attendanceError,
    reviewing,
    attendanceReview: attendance?.review ?? null,
    retryAttendance: () => setRetries((count) => count + 1),
    recordAttendance: (review) => setAttendance({ key: attendanceKey, review }),
  };
}
