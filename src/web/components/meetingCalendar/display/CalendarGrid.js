import { formatTime } from "@/lib/shared/format";
import {
  EmptyCell,
  CalendarCell,
} from "@/components/meetingCalendar/display/CalendarCell";

export function CalendarGrid({
  range,
  inputs,
  paint,
  preview,
  cellModels,
  cells,
  blockedEditing,
}) {
  const {
    columns,
    rangeLabel,
    painting,
    paintReadOnly,
    pickLocked,
    paintHelpId,
    pickLockHelpId,
    maxRows,
  } = range;
  const {
    handleKeyDown,
    handleClick,
    handleFocus,
    handlePointerOver,
    handlePointerLeave,
  } = inputs;
  const { handlePointerDown, handlePointerMove, finishStroke } = paint;
  const { focusColumnIndex } = preview;
  const { rovingIndex, selectedIndices } = cells;

  const rowTemplate = `var(--rv-cal-time-w) repeat(${columns.length}, minmax(0, 1fr))`;

  const gridLabel = `Meeting time calendar, ${rangeLabel}`;

  return (
    <div
      className="meeting-calendar__grid"
      role="grid"
      aria-label={painting ? `${gridLabel}, marking blocked times` : gridLabel}
      aria-multiselectable={painting ? "true" : undefined}
      aria-readonly={paintReadOnly || pickLocked ? "true" : undefined}
      aria-describedby={
        painting ? paintHelpId : pickLocked ? pickLockHelpId : undefined
      }
      aria-colcount={columns.length + 1}
      aria-rowcount={maxRows + 1}
      onKeyDown={handleKeyDown}
      onClick={handleClick}
      onFocus={handleFocus}
      onPointerOver={handlePointerOver}
      onPointerLeave={handlePointerLeave}
      onPointerDown={painting ? handlePointerDown : undefined}
      onPointerMove={painting ? handlePointerMove : undefined}
      onPointerUp={painting ? finishStroke : undefined}
      onPointerCancel={painting ? finishStroke : undefined}
      onLostPointerCapture={painting ? finishStroke : undefined}
    >
      <div
        className="meeting-calendar__header"
        role="row"
        aria-rowindex={1}
        style={{ gridTemplateColumns: rowTemplate }}
      >
        <div
          className="meeting-calendar__time-header"
          role="columnheader"
          aria-colindex={1}
        >
          Time
        </div>
        {columns.map((column, columnIndex) => (
          <div
            key={column.key}
            className={`meeting-calendar__column-header${columnIndex === focusColumnIndex ? " meeting-calendar__column-header--focus" : ""}`}
            role="columnheader"
            aria-colindex={columnIndex + 2}
            title={`${column.headerLabel}, ${column.subLabel}`}
          >
            <span className="meeting-calendar__column-day">
              {column.headerLabel}
            </span>
            <span className="meeting-calendar__column-date">
              {column.subLabel}
            </span>
          </div>
        ))}
      </div>
      <div role="rowgroup">
        {Array.from({ length: maxRows }, (_, row) => {
          const firstSlot = columns.find((column) => column.slots[row])?.slots[
            row
          ];
          return (
            <div
              key={row}
              className="meeting-calendar__row"
              role="row"
              aria-rowindex={row + 2}
              style={{ gridTemplateColumns: rowTemplate }}
            >
              <div
                className="meeting-calendar__row-header"
                role="rowheader"
                aria-colindex={1}
              >
                {firstSlot ? formatTime(firstSlot.localStart) : ""}
                {firstSlot?.startDayOffset ? (
                  <small> +{firstSlot.startDayOffset}d</small>
                ) : null}
              </div>
              {columns.map((column, columnIndex) => {
                const slot = column.slots[row];
                if (!slot) {
                  return (
                    <EmptyCell
                      key={`${column.key}:empty:${row}`}
                      columnIndex={columnIndex}
                      headerLabel={column.headerLabel}
                    />
                  );
                }
                return (
                  <CalendarCell
                    key={slot.index}
                    model={cellModels.get(slot.index)}
                    columnIndex={columnIndex}
                    tabIndex={slot.index === rovingIndex ? 0 : -1}
                    selected={selectedIndices.has(slot.index)}
                    mark={
                      painting
                        ? Number(blockedEditing.marks[slot.index]) > 0
                        : undefined
                    }
                    readOnly={paintReadOnly}
                  />
                );
              })}
            </div>
          );
        })}
      </div>
    </div>
  );
}
