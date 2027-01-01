// "final_confirmation" → "Final confirmation"
export function operationLabel(operation) {
  const words = String(operation).replaceAll("_", " ").trim();
  return words.charAt(0).toUpperCase() + words.slice(1);
}

export function deliveryFrom(request) {
  return request?.delivery || request?.summary || {};
}

export function deliveryWaiting(delivery) {
  return (
    Number(delivery.pending || 0) +
    Number(delivery.processing || 0) +
    Number(delivery.retry || 0)
  );
}

// The numbers the delivery card shows for a run, which are also what two
// reads of the same run are compared on to tell whether anything moved.
export function deliveryCounts(request) {
  const delivery = deliveryFrom(request);
  return {
    total:
      delivery.total ?? delivery.recipientTotal ?? request.recipientCount ?? 0,
    sent: Number(delivery.sent || 0),
    waiting: deliveryWaiting(delivery),
    failed: Number(delivery.permanentFailure || 0),
    canceled: Number(delivery.canceled || 0),
  };
}

export function MetricListItem({ value, label }) {
  return (
    <li className="metric-list__item">
      <strong className="metric-list__value">{value}</strong>{" "}
      <span className="metric-list__label">{label}</span>
    </li>
  );
}
