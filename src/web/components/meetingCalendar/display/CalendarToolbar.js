import {
  CalendarIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  GroupIcon,
  VirtualIcon,
} from "@/components/ui/icons";

const CHANNELS = [
  { key: "inperson", label: "In person", Icon: GroupIcon },
  { key: "virtual", label: "Virtual", Icon: VirtualIcon },
];

const METRICS = [
  { key: "weighted", label: "Weighted" },
  { key: "unweighted", label: "Unweighted" },
];

export function CalendarToolbar({ range, channel, onChannelChange }) {
  const {
    kind,
    mixed,
    painting,
    paintReadOnly,
    metric,
    setMetric,
    navigate,
    effectiveView,
    rangeLabel,
    totalPages,
    goToThisWeek,
  } = range;

  const previousLabel = kind === "weekday" ? "Previous week" : "Previous dates";
  const nextLabel = kind === "weekday" ? "Next week" : "Next dates";

  return (
    <div className="meeting-calendar__toolbar">
      {mixed && (
        <div role="group" aria-label="Meeting channel" className="btn-group">
          {CHANNELS.map(({ key, label, Icon }) => (
            <button
              key={key}
              type="button"
              className={`btn app-btn ${channel === key ? "btn-primary" : "btn-outline-secondary"}`}
              aria-pressed={channel === key}
              onClick={() => onChannelChange?.(key)}
            >
              <span className="app-btn-icon" aria-hidden="true">
                <Icon />
              </span>
              {label}
            </button>
          ))}
        </div>
      )}
      {painting ? (
        <span className="meeting-calendar__mode">
          {paintReadOnly
            ? "Blocked times (read-only)"
            : "Marking blocked times"}
        </span>
      ) : (
        <div role="group" aria-label="Shading" className="btn-group">
          {METRICS.map(({ key, label }) => (
            <button
              key={key}
              type="button"
              className={`btn ${metric === key ? "btn-primary" : "btn-outline-secondary"}`}
              aria-pressed={metric === key}
              onClick={() => setMetric(key)}
            >
              {label}
            </button>
          ))}
        </div>
      )}
      <div
        role="group"
        aria-label="Calendar range"
        className="meeting-calendar__range"
      >
        {/* One boxed control: previous, the range shown, next. */}
        <div className="meeting-calendar__stepper">
          <button
            type="button"
            className="btn btn-outline-secondary app-btn"
            aria-label={previousLabel}
            onClick={() => navigate(-1)}
            disabled={kind === "date" && (effectiveView.page || 0) <= 0}
          >
            <span className="app-btn-icon" aria-hidden="true">
              <ChevronLeftIcon />
            </span>
          </button>
          <span className="meeting-calendar__range-label" aria-live="polite">
            {rangeLabel}
          </span>
          <button
            type="button"
            className="btn btn-outline-secondary app-btn"
            aria-label={nextLabel}
            onClick={() => navigate(1)}
            disabled={
              kind === "date" && (effectiveView.page || 0) >= totalPages - 1
            }
          >
            <span className="app-btn-icon" aria-hidden="true">
              <ChevronRightIcon />
            </span>
          </button>
        </div>
        {kind === "weekday" && (
          <button
            type="button"
            className="btn btn-outline-secondary app-btn meeting-calendar__today"
            onClick={goToThisWeek}
          >
            <span className="app-btn-icon" aria-hidden="true">
              <CalendarIcon />
            </span>
            This week
          </button>
        )}
      </div>
    </div>
  );
}
