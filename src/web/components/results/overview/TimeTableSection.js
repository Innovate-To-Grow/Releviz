import StatusBadge from "@/components/feedback/StatusBadge";
import { ChevronDownIcon, GroupIcon, VirtualIcon } from "@/components/ui/icons";

/**
 * One collapsible step under the Time Table calendar (Blocked times,
 * Finalize), or one nested in a step (Recommended times, inside Finalize).
 * The heading sits in the summary, so the step keeps its name while closed;
 * with `focusable` it takes programmatic focus (Finalize is focused after a
 * calendar pick), and the summary is always rendered, so that focus can land
 * even before the step is open.
 */
export function TimeTableSection({
  id,
  className = "",
  headingId,
  headingLevel = 4,
  title,
  hint,
  open,
  onToggle,
  headingRef,
  focusable = false,
  children,
}) {
  const Heading = `h${headingLevel}`;
  return (
    <details
      id={id}
      className={`disclosure time-table__section ${className}`.trim()}
      aria-labelledby={headingId}
      open={open}
      onToggle={(toggleEvent) => {
        // A nested step's toggle is its own business, not this step's.
        if (toggleEvent.target !== toggleEvent.currentTarget) return;
        onToggle(toggleEvent.currentTarget.open);
      }}
    >
      <summary className="time-table__summary">
        <span className="disclosure__summary-copy">
          <Heading
            id={headingId}
            ref={headingRef}
            tabIndex={focusable ? -1 : undefined}
            className="time-table__section-title"
          >
            {title}
          </Heading>
          <small className="time-table__section-hint">{hint}</small>
        </span>
        <span className="disclosure__chevron" aria-hidden="true">
          <ChevronDownIcon />
        </span>
      </summary>
      <div className="disclosure__content time-table__section-content d-flex flex-column gap-3">
        {children}
      </div>
    </details>
  );
}

export function ChannelBadge({ channel, className = "" }) {
  const isVirtual = channel === "virtual";
  const Icon = isVirtual ? VirtualIcon : GroupIcon;
  return (
    <StatusBadge status="neutral" dot={false} className={className}>
      <span className="icon-inline" aria-hidden="true">
        <Icon />
      </span>
      {isVirtual ? "Virtual" : "In person"}
    </StatusBadge>
  );
}
