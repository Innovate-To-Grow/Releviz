// What one counted person's answers mean for the window as a whole. A
// "partial" is either free for all of it but only if needed somewhere (their
// lowest slot is 0.5), or free for only some of it (their lowest slot is 0).
function attendanceAvailability({ status, minimumAvailability }) {
  if (status === "available") return "Fully available";
  if (status === "unavailable") return "Not available";
  return minimumAvailability > 0
    ? "Available if needed"
    : "Available for part of it";
}

const EXCLUSION_REASON_LABELS = {
  organizerExcluded: "Excluded by organizer",
  hidden: "Hidden from results",
  invalidResponse: "Invalid response",
};

export function AttendanceTiles({ review, className = "" }) {
  return (
    <div
      role="group"
      className={`metric-tiles attendance-review ${className}`.trim()}
      aria-label="Attendance review"
    >
      {[
        ["Available", review.availableParticipantTotal],
        ["Partial", review.partialParticipantTotal],
        ["Unavailable", review.unavailableParticipantTotal],
        ["Unanswered", review.unansweredParticipantTotal],
        ["Excluded", review.excludedParticipantTotal],
      ].map(([label, value]) => (
        <div key={label} className="metric-tile attendance-review__item">
          <span className="metric-tile__label">{label}</span>
          <strong className="metric-tile__value attendance-review__value">
            {value || 0}
          </strong>
        </div>
      ))}
    </div>
  );
}

// Per-person breakdown behind the attendance count tiles: counted responses
// first, then people who never answered, then anyone left out of results.
export function AttendanceReviewTable({ review, className = "" }) {
  const rows = [
    ...(review.participants || []).map((participant) => ({
      key: `counted:${participant.participantId}`,
      name: participant.name,
      response: "Submitted",
      availability: attendanceAvailability(participant),
    })),
    ...(review.unansweredParticipants || []).map((participant) => ({
      key: `unanswered:${participant.participantId}`,
      name: participant.name,
      response: "Not submitted",
      availability: "—",
    })),
    ...(review.excludedParticipants || []).map((participant) => ({
      key: `excluded:${participant.participantId}`,
      name: participant.name,
      response: "Not included",
      availability:
        EXCLUSION_REASON_LABELS[participant.reason] || participant.reason,
    })),
  ];
  if (rows.length === 0) return null;
  return (
    <div
      className={`table-responsive attendance-table ${className}`.trim()}
      role="region"
      aria-label="Attendance by person"
      tabIndex={0}
    >
      <table className="table table-sm align-middle attendance-table__table">
        <caption className="visually-hidden">Attendance by person</caption>
        <thead>
          <tr>
            <th scope="col">Person</th>
            <th scope="col">Response</th>
            <th scope="col">Availability</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.key}>
              <th scope="row">{row.name}</th>
              <td>{row.response}</td>
              <td>{row.availability}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
