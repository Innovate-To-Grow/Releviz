import {
  AttendanceTiles,
  AttendanceReviewTable,
} from "@/components/results/attendance/AttendanceReview";
import { useState } from "react";
import AppButton from "@/components/ui/AppButton";
import { CalendarCheckIcon, DownloadIcon } from "@/components/ui/icons";
import { downloadFinalCalendar } from "@/lib/api/events";
import { formatInTimezone } from "@/components/results/overview/eventPresentation";

export function FinalizedMeeting({
  meeting,
  event,
  downloadRef,
  download,
  downloading,
  notices,
  attendanceReview,
}) {
  return (
    <>
      <div className="finalized-meeting">
        <div className="finalized-meeting__summary">
          <strong className="finalized-meeting__time">
            {formatInTimezone(meeting.startsAt, event.timezone)} –{" "}
            {formatInTimezone(meeting.endsAt, event.timezone)}
          </strong>
          <span className="finalized-meeting__meta">
            <span className="icon-inline me-1" aria-hidden="true">
              <CalendarCheckIcon />
            </span>
            {meeting.channel === "virtual" ? "Virtual" : "In person"} ·{" "}
            {meeting.location || "Location TBD"}
          </span>
        </div>
        <div className="finalized-meeting__actions">
          <AppButton
            ref={downloadRef}
            variant="outlined"
            icon={<DownloadIcon />}
            onClick={download}
            disabled={downloading}
          >
            {downloading ? "Preparing…" : "Download calendar (.ics)"}
          </AppButton>
        </div>
      </div>
      {notices && <div className="mt-3">{notices}</div>}
      {attendanceReview && (
        <>
          <AttendanceTiles review={attendanceReview} className="mt-3" />
          <AttendanceReviewTable review={attendanceReview} className="mt-3" />
        </>
      )}
    </>
  );
}

export function useCalendarDownload({ setError, getToken, event }) {
  const [downloading, setDownloading] = useState(false);

  const download = async () => {
    setDownloading(true);
    setError("");
    try {
      const token = await getToken();
      const { blob, filename } = await downloadFinalCalendar(event.code, token);
      const href = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = href;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(href), 0);
    } catch (requestError) {
      setError(
        requestError.message || "Unable to download the calendar invitation.",
      );
    } finally {
      setDownloading(false);
    }
  };

  return { downloading, download };
}
