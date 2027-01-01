export function SummaryItem({
  icon: Icon,
  label,
  primary,
  secondary,
  confirmed,
}) {
  return (
    <div
      className={`summary-tile event-overview-summary__item${confirmed ? " summary-tile--confirmed event-overview-summary__item--confirmed" : ""}`}
    >
      <dt className="event-overview-summary__label">
        <span className="summary-tile__icon" aria-hidden="true">
          <Icon />
        </span>
        <span>{label}</span>
      </dt>
      <dd className="event-overview-summary__value">
        <strong>{primary || "Not set"}</strong>
        {secondary && <span>{secondary}</span>}
      </dd>
    </div>
  );
}

export function DetailItem({ label, value }) {
  return (
    <div className="detail-list__item event-overview-details__item">
      <dt>{label}</dt>
      <dd>{value ?? "Not set"}</dd>
    </div>
  );
}
