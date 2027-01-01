import {
  lerpColor,
  lerpVirtualColor,
} from "@/components/availability/ColorUtils";
import { availabilityKey } from "@/components/availability/Availability";
import { formatTime } from "@/lib/shared/format";
import { isBlocked } from "@/components/grid/geometry";

function slotLabel(slot) {
  const startDay = slot.startDayOffset ? ` +${slot.startDayOffset}d` : "";
  const endDay = slot.endDayOffset ? ` +${slot.endDayOffset}d` : "";
  const startOffset = slot.startOffset ? ` ${slot.startOffset}` : "";
  const endOffset = slot.endOffset ? ` ${slot.endOffset}` : "";
  return `${formatTime(slot.localStart)}${startDay}${startOffset} – ${formatTime(
    slot.localEnd,
  )}${endDay}${endOffset}`;
}

// Non-color cue rendered inside editable cells. Read-only aggregate grids show
// the numeric value instead (see `showValues`).
function cellGlyph(level) {
  if (level === "free") return "✓";
  if (level === "partial") return "◐";
  return "";
}

export function ScheduleCell({
  group,
  row,
  column,
  interactionFor,
  schedule,
  participantDetails,
  readOnly,
  virtual,
  showValues,
}) {
  const slot = group.slots?.[row];
  if (!slot) {
    return (
      <div
        className="schedule-grid-cell schedule-grid-cell-empty"
        role="gridcell"
        aria-colindex={column + 2}
        aria-label={`${group.label}, no slot at this time`}
        aria-disabled="true"
        data-first-row={row === 0 ? "true" : undefined}
        data-first-column={column === 0 ? "true" : undefined}
      />
    );
  }

  const index = slot.index;
  if (isBlocked(slot)) {
    const blockedLabel = `${group.label}, ${slotLabel(slot)}, blocked for this event`;
    return (
      <div
        className="schedule-grid-cell schedule-grid-cell-blocked"
        role="gridcell"
        aria-colindex={column + 2}
        aria-label={blockedLabel}
        aria-disabled="true"
        data-cell-idx={index}
        data-blocked="true"
        data-first-row={row === 0 ? "true" : undefined}
        data-first-column={column === 0 ? "true" : undefined}
        title={blockedLabel}
      />
    );
  }

  const interaction = interactionFor(index);

  const value = Number(schedule[index] || 0);
  const level = availabilityKey(value);
  const details = participantDetails
    ? participantDetails
        .filter((participant) => Number(participant.schedule[index] || 0) > 0)
        .map(
          (participant) =>
            `${participant.name}: ${Number(participant.schedule[index]).toFixed(
              2,
            )}`,
        )
        .join("\n")
    : "";
  const title = details ? `${slotLabel(slot)}\n${details}` : slotLabel(slot);

  return (
    <div
      className="schedule-grid-cell"
      role="gridcell"
      {...interaction}
      aria-colindex={column + 2}
      aria-label={`${group.label}, ${slotLabel(slot)}, availability ${value}`}
      aria-readonly={readOnly ? "true" : undefined}
      aria-selected={readOnly ? undefined : value > 0}
      data-cell-idx={index}
      data-availability={level}
      data-first-row={row === 0 ? "true" : undefined}
      data-first-column={column === 0 ? "true" : undefined}
      title={title}
      style={{
        backgroundColor: virtual ? lerpVirtualColor(value) : lerpColor(value),
      }}
    >
      {showValues ? (
        value.toFixed(2).replace(/\.00$/, "")
      ) : (
        <span className="schedule-grid-cell__glyph" aria-hidden="true">
          {cellGlyph(level)}
        </span>
      )}
    </div>
  );
}
