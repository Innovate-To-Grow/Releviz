"use client";

import { forwardRef } from "react";
import EmptyState from "@/components/feedback/EmptyState";
import { CalendarIcon } from "@/components/ui/icons";
import { useMeetingCalendar } from "@/components/meetingCalendar/model/useMeetingCalendar";
import { CalendarToolbar } from "@/components/meetingCalendar/display/CalendarToolbar";
import { CalendarGrid } from "@/components/meetingCalendar/display/CalendarGrid";
import { CalendarOverlays } from "@/components/meetingCalendar/display/CalendarOverlays";
import { CalendarLegend } from "@/components/meetingCalendar/display/CalendarLegend";

/**
 * Calendar for reviewing group availability and picking the meeting window.
 *
 * Columns are real dates (the enabled weekdays of one week for weekly events,
 * or up to seven configured dates). Cells are shaded by weighted or
 * unweighted availability; ranked recommendations are drawn as outlined
 * blocks while `showRankedWindows` is true (the recommended times in the
 * Time Table's Finalize step are open), and picking a cell inside one still
 * yields that recommended time either way. Clicking (or pressing Enter/Space on) any startable cell selects a
 * window of the event's meeting duration beginning there. A slot the
 * organizer blocked (`data-blocked-slot`) is neutral: no share, no tone. So is
 * every slot while there is no results snapshot yet or it counts nobody (all
 * its shares are 0, which would read as "nobody is free"). An
 * open slot whose window would run into a block is unpickable too
 * (`data-state="blocked"`) but keeps its share, like a tail cell.
 *
 * `highlightRank` emphasizes one recommended time's outline (the chip the
 * organizer points at). The Finalize step's Other times picker shows what
 * it is choosing here too: `focusColumn` (a column key) highlights the day
 * it lists, and `previewWindow` (`{ startsAt, slotIndices, groupKey, label }`)
 * draws the time under the pointer or focus, when it is on screen.
 *
 * `pickLock` (a sentence saying why, e.g. the meeting is finalized) turns
 * picking off: no cell selects a window, nothing previews one, and the pick
 * itself is not drawn, so the confirmed meeting stands alone. The grid is
 * read-only and described by that sentence.
 *
 * With `blockedEditing` set (the Time Table's Blocked times step is open) the
 * calendar is the block editor: every slot cell paints the draft with the
 * step's brush (a stroke by pointer, Enter/Space by keyboard), and picking,
 * the overlays, the shading and the percentages are off until the step
 * closes. `blockedEditing` is `{ marks, onPaint(index), readOnly }`.
 */
const MeetingCalendar = forwardRef(function MeetingCalendar(
  {
    event,
    results = null,
    channel,
    onChannelChange,
    selection = null,
    onSelect,
    now = null,
    defaultMetric = "weighted",
    showRankedWindows = true,
    highlightRank = null,
    previewWindow = null,
    focusColumn = null,
    blockedEditing = null,
    pickLock = null,
  },
  ref,
) {
  const {
    range,
    blocksView,
    preview,
    cellModels,
    cells,
    paint,
    inputs,
    scroll,
  } = useMeetingCalendar({
    event,
    defaultMetric,
    results,
    blockedEditing,
    pickLock,
    selection,
    channel,
    now,
    showRankedWindows,
    previewWindow,
    focusColumn,
    highlightRank,
    ref,
    onSelect,
  });
  const {
    groups,
    finalMeeting,
    painting,
    pickLocked,
    metric,
    columns,
    paintHelpId,
    paintReadOnly,
    kind,
    pickLockHelpId,
  } = range;
  const { scrollRef } = scroll;

  if (!groups.length) {
    return (
      <EmptyState
        headingLevel={4}
        icon={<CalendarIcon />}
        title="No schedule slots are configured."
      >
        <p className="mb-0">
          Edit the event schedule to add days and a time range first.
        </p>
      </EmptyState>
    );
  }

  const overnight = groups.some((group) =>
    group.slots.some((slot) => slot.startDayOffset || slot.endDayOffset),
  );
  // Once a meeting is confirmed the ranked outlines recede so it stands out.
  const finalized = Boolean(finalMeeting) && finalMeeting.active !== false;

  return (
    <div
      className={`meeting-calendar${overnight ? " meeting-calendar--overnight" : ""}${finalized ? " meeting-calendar--finalized" : ""}${painting ? " meeting-calendar--painting" : ""}${pickLocked ? " meeting-calendar--pick-locked" : ""}`}
      data-channel={channel}
      data-metric={metric}
      data-mode={painting ? "blocked-editing" : undefined}
      style={{ "--rv-cal-columns": columns.length }}
    >
      <CalendarToolbar
        range={range}
        channel={channel}
        onChannelChange={onChannelChange}
      />

      {painting && (
        <p id={paintHelpId} className="visually-hidden">
          {paintReadOnly
            ? "Blocked times are read-only for this event: the marks show what is blocked, and painting is off until the event is reactivated."
            : "Press Enter or Space to mark the focused time with the selected brush. Drag with a pointer to paint several times."}
          {kind === "weekday"
            ? " A mark applies to that weekday every week."
            : ""}
        </p>
      )}
      {pickLocked && (
        <p id={pickLockHelpId} className="visually-hidden">
          {pickLock}
        </p>
      )}

      <div className="meeting-calendar__scroll" ref={scrollRef}>
        <div className="meeting-calendar__canvas">
          <CalendarGrid
            range={range}
            inputs={inputs}
            paint={paint}
            preview={preview}
            cellModels={cellModels}
            cells={cells}
            blockedEditing={blockedEditing}
          />

          <CalendarOverlays
            preview={preview}
            range={range}
            blocksView={blocksView}
            highlightRank={highlightRank}
            previewWindow={previewWindow}
          />
        </div>
      </div>

      <CalendarLegend
        range={range}
        showRankedWindows={showRankedWindows}
        event={event}
        cells={cells}
      />
    </div>
  );
});

export default MeetingCalendar;
