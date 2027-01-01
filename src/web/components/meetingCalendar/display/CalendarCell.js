import { memo } from "react";

export const CalendarCell = memo(function CalendarCell({
  model,
  tabIndex,
  selected,
  columnIndex,
  mark,
  readOnly,
}) {
  if (!model) return null;
  // Blocked-times painting: the cell is a paint target on a neutral surface,
  // a red ✕ when marked; no availability tone, figure or pick state.
  if (mark !== undefined) {
    const label = `${model.editLabel}, ${mark ? "blocked" : "open"}`;
    return (
      <div
        role="gridcell"
        className="meeting-calendar__cell meeting-calendar__cell--paint"
        data-cell-idx={model.index}
        data-row={model.row}
        data-blocked-paint={mark ? "true" : "false"}
        aria-colindex={columnIndex + 2}
        aria-selected={mark ? "true" : "false"}
        aria-readonly={readOnly ? "true" : undefined}
        aria-label={label}
        title={label}
        tabIndex={tabIndex}
      >
        <span className="meeting-calendar__cell-value" aria-hidden="true">
          {mark ? "✕" : ""}
        </span>
      </div>
    );
  }
  return (
    <div
      role="gridcell"
      className={`meeting-calendar__cell${model.neutral ? " meeting-calendar__cell--neutral" : ""}`}
      data-cell-idx={model.index}
      data-row={model.row}
      data-state={model.state}
      data-blocked-slot={model.blockedSlot ? "true" : undefined}
      data-level={model.level}
      aria-colindex={columnIndex + 2}
      aria-disabled={model.pickable ? undefined : "true"}
      aria-selected={selected ? "true" : undefined}
      aria-label={model.ariaLabel}
      title={model.title}
      tabIndex={tabIndex}
      style={
        model.background ? { backgroundColor: model.background } : undefined
      }
    >
      <span className="meeting-calendar__cell-value" aria-hidden="true">
        {model.percentText}
      </span>
    </div>
  );
});

export function EmptyCell({ columnIndex, headerLabel }) {
  return (
    <div
      role="gridcell"
      className="meeting-calendar__cell meeting-calendar__cell--empty"
      aria-colindex={columnIndex + 2}
      aria-disabled="true"
      aria-label={`${headerLabel}, no slot at this time`}
    />
  );
}
