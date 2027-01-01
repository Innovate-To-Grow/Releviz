"use client";

import { formatTime } from "@/lib/shared/format";
import { useGridInteraction } from "@/components/grid/useGridInteraction";
import { ScheduleCell } from "@/components/grid/ScheduleCell";

const TIME_COLUMN_WIDTH = 72;

const MIN_COLUMN_WIDTH = 88;

/**
 * Availability grid: columns are days (or dates), rows are time slots.
 *
 * Interaction model (unchanged from the previous design):
 * - pointer down starts a stroke and paints the cell; moving over other cells
 *   while the pointer is held paints them once each (mouse, pen, touch);
 * - Enter/Space paints the focused cell; arrow keys, Home/End and Ctrl+Home/End
 *   move a roving tab stop between cells;
 * - `readOnly` grids expose values without tab stops.
 *
 * `label` renders a visible title and names the grid; `ariaLabel` names it
 * without a title, for hosts that already show a heading.
 *
 * Organizer-blocked slots (`slot.blocked`) keep their grid position and index
 * but render as inert grey-striped cells: no availability colour or glyph
 * (whatever value is stored at that index), no tab stop, no pointer or
 * keyboard handlers, and strokes and arrow keys pass over them. The organizer
 * edits those blocks on the Time Table's meeting calendar, never here.
 */
function ScheduleGrid({
  schedule = [],
  slotGroups = [],
  readOnly,
  showValues,
  onCellPaint,
  label,
  ariaLabel,
  virtual = false,
  participantDetails,
  compact = false,
}) {
  const groups = Array.isArray(slotGroups) ? slotGroups : [];
  const maxRows = groups.reduce(
    (largest, group) => Math.max(largest, group?.slots?.length || 0),
    0,
  );

  const interactionFor = useGridInteraction({ groups, readOnly, onCellPaint });

  const columnWidth = compact ? 72 : MIN_COLUMN_WIDTH;
  const rowTemplate = `${TIME_COLUMN_WIDTH}px repeat(${groups.length}, minmax(${columnWidth}px, 1fr))`;

  return (
    <div
      className={`schedule-grid-shell${compact ? " schedule-grid-shell--compact" : ""}`}
    >
      {label && <h4 className="schedule-grid-title">{label}</h4>}
      <div
        className="schedule-grid-scroll"
        // Read-only grids have no focusable cells, so the scroll region itself
        // must be reachable from the keyboard.
        tabIndex={readOnly && groups.length > 0 ? 0 : undefined}
      >
        {groups.length === 0 ? (
          <p className="schedule-grid-empty">
            No schedule slots are configured.
          </p>
        ) : (
          <div
            className="schedule-grid"
            role="grid"
            aria-label={ariaLabel || label || "Availability"}
            aria-colcount={groups.length + 1}
            aria-rowcount={maxRows + 1}
            aria-readonly={readOnly ? "true" : undefined}
            style={{
              minWidth: `max(100%, ${TIME_COLUMN_WIDTH + groups.length * columnWidth}px)`,
            }}
          >
            <div
              className="schedule-grid-header"
              role="row"
              aria-rowindex={1}
              style={{ gridTemplateColumns: rowTemplate }}
            >
              <div
                className="schedule-grid-time-header"
                role="columnheader"
                aria-colindex={1}
              >
                Time
              </div>
              {groups.map((group, column) => (
                <div
                  className="schedule-grid-column-header"
                  role="columnheader"
                  aria-colindex={column + 2}
                  key={group.key}
                  title={group.label}
                >
                  {group.label}
                </div>
              ))}
            </div>

            <div className="schedule-grid-body" role="rowgroup">
              {Array.from({ length: maxRows }, (_, row) => {
                const firstSlot = groups.find((group) => group.slots?.[row])
                  ?.slots?.[row];
                return (
                  <div
                    className="schedule-grid-row"
                    key={row}
                    role="row"
                    aria-rowindex={row + 2}
                    style={{ gridTemplateColumns: rowTemplate }}
                  >
                    <div
                      className="schedule-grid-row-header"
                      role="rowheader"
                      aria-colindex={1}
                      data-first-row={row === 0 ? "true" : undefined}
                    >
                      {firstSlot ? formatTime(firstSlot.localStart) : ""}
                    </div>
                    {groups.map((group, column) => {
                      const slot = group.slots?.[row];
                      return (
                        <ScheduleCell
                          key={slot ? slot.index : `${group.key}:empty:${row}`}
                          group={group}
                          row={row}
                          column={column}
                          interactionFor={interactionFor}
                          schedule={schedule}
                          participantDetails={participantDetails}
                          readOnly={readOnly}
                          virtual={virtual}
                          showValues={showValues}
                        />
                      );
                    })}
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export default ScheduleGrid;
