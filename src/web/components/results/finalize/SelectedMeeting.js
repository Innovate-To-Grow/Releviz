import Alert from "@/components/feedback/Alert";
import AppButton from "@/components/ui/AppButton";
import FormField from "@/components/ui/FormField";
import StatusBadge from "@/components/feedback/StatusBadge";
import { FinalizeIcon } from "@/components/ui/icons";
import { percentOf } from "@/components/results/recommendations/scores";
import { ChannelBadge } from "@/components/results/overview/TimeTableSection";
import { formatInTimezone } from "@/components/results/overview/eventPresentation";

import {
  AttendanceTiles,
  AttendanceReviewTable,
} from "@/components/results/attendance/AttendanceReview";
function SelectionMetrics({ metrics }) {
  if (!metrics) return null;
  if (metrics.weighted === null && metrics.unweighted === null) {
    return (
      <p className="final-candidate__metrics mb-0">
        No responses have been counted yet.
      </p>
    );
  }
  if (metrics.exact) {
    const parts = [
      `${percentOf(metrics.weighted)}% weighted`,
      `${percentOf(metrics.unweighted)}% unweighted`,
    ];
    if (metrics.fullyAvailableParticipantTotal != null)
      parts.push(`${metrics.fullyAvailableParticipantTotal} fully available`);
    if (metrics.partiallyAvailableParticipantTotal != null)
      parts.push(
        `${metrics.partiallyAvailableParticipantTotal} partially available`,
      );
    if (metrics.unavailableParticipantTotal != null)
      parts.push(`${metrics.unavailableParticipantTotal} unavailable`);
    return <p className="final-candidate__metrics mb-0">{parts.join(" · ")}</p>;
  }
  return (
    <p className="final-candidate__metrics mb-0">
      Up to {percentOf(metrics.weighted)}% weighted ·{" "}
      {percentOf(metrics.unweighted)}% unweighted across this window (its lowest
      slot; people must be free for all of it).
    </p>
  );
}

export function SelectedMeeting({
  selection,
  event,
  location,
  onLocationChange,
  canFinalize,
  notices,
  review,
  approval,
}) {
  const {
    reviewable,
    attendanceReady,
    reviewing,
    attendanceError,
    attendanceReview,
    retryAttendance,
  } = review;
  const { confirming, preparing, openFinalize } = approval;
  return (
    <div className="finalize-block__workspace d-flex flex-column gap-3">
      <div className="final-candidate">
        <div className="final-candidate__heading">
          <strong className="final-candidate__title">
            {selection.label || "Selected window"}
          </strong>
          <ChannelBadge
            channel={selection.channel}
            className="final-candidate__channel"
          />
          {selection.metrics?.rank != null ? (
            <StatusBadge status="primary" dot={false}>
              Recommended #{selection.metrics.rank}
            </StatusBadge>
          ) : (
            <StatusBadge status="neutral" dot={false}>
              Custom window
            </StatusBadge>
          )}
        </div>
        <p className="final-candidate__time">
          {formatInTimezone(selection.startsAt, event.timezone)} –{" "}
          {formatInTimezone(selection.endsAt, event.timezone)}{" "}
          <small className="text-secondary">({event.timezone || "UTC"})</small>
        </p>
        <SelectionMetrics metrics={selection.metrics} />
        {selection.rescheduled && (
          <p className="final-candidate__note mb-0 mt-1 small text-secondary">
            The suggested date has passed; this uses the next occurrence.
          </p>
        )}
      </div>
      {reviewable &&
        (attendanceError ? (
          <Alert variant="danger" role="alert">
            <div className="d-flex flex-wrap align-items-center justify-content-between gap-2">
              <span>{attendanceError}</span>
              <AppButton variant="outlined" size="sm" onClick={retryAttendance}>
                Try again
              </AppButton>
            </div>
          </Alert>
        ) : (
          <div className="d-flex flex-column gap-2">
            {attendanceReview && <AttendanceTiles review={attendanceReview} />}
            <p className="text-secondary small mb-0" role="status">
              {reviewing
                ? "Reviewing attendance…"
                : "Attendance review is current for this candidate."}
            </p>
          </div>
        ))}
      <FormField label="Location or meeting link">
        <input
          type="text"
          className="form-control"
          value={location}
          maxLength={500}
          disabled={preparing || confirming}
          onChange={(changeEvent) => onLocationChange(changeEvent.target.value)}
        />
      </FormField>
      <div className="finalize-block__actions d-flex flex-wrap gap-2">
        <AppButton
          variant="filled"
          icon={<FinalizeIcon />}
          busy={preparing}
          onClick={openFinalize}
          disabled={!canFinalize || !attendanceReady || preparing || confirming}
        >
          {confirming
            ? "Finalizing…"
            : preparing
              ? "Preparing…"
              : "Finalize meeting"}
        </AppButton>
      </div>
      {!canFinalize && (
        <Alert variant="warning" role="note">
          Reactivate this event before finalizing a meeting time.
        </Alert>
      )}
      {notices}
      {attendanceReview && !attendanceError && (
        <AttendanceReviewTable review={attendanceReview} />
      )}
    </div>
  );
}
