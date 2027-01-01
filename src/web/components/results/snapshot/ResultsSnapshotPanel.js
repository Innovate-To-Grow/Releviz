import { forwardRef } from "react";
import Alert from "@/components/feedback/Alert";
import Panel from "@/components/ui/Panel";
import { useLiveSnapshot } from "@/components/results/snapshot/useLiveSnapshot";
import { useResultsPicker } from "@/components/results/snapshot/useResultsPicker";
import { usePinnedCalendar } from "@/components/results/snapshot/usePinnedCalendar";
import { useCalendarNavigation } from "@/components/results/snapshot/useCalendarNavigation";
import { SnapshotStatus } from "@/components/results/snapshot/SnapshotStatus";
import { AvailabilityCalendar } from "@/components/results/snapshot/AvailabilityCalendar";
import { SchedulingSteps } from "@/components/results/snapshot/SchedulingSteps";

/**
 * Time Table: the meeting-time calendar (group availability heatmap, any
 * startable cell pickable) with two collapsed steps under it: Blocked times
 * (while it is open the calendar paints blocked times instead of picking,
 * with the tools in a bar pinned under the calendar) and Finalize (which
 * opens itself on a pick). Finalize holds the Recommended times, which also
 * switch the recommended outlines on the calendar on while they are open.
 */
export const ResultsSnapshotPanel = forwardRef(function ResultsSnapshotPanel(
  {
    event,
    setEvent,
    getToken,
    invalidationKey,
    onChoose,
    onSelect,
    onEventSaved,
    pushed = false,
    selection = null,
    headingRef,
    finalizeHeadingRef,
    onDeliveryRequest,
  },
  forwardedRef,
) {
  const live = useLiveSnapshot({
    getToken,
    event,
    forwardedRef,
    invalidationKey,
    pushed,
  });

  const picker = useResultsPicker({ event, getToken, onEventSaved, live });

  const pinned = usePinnedCalendar({ picker, live });

  const navigation = useCalendarNavigation({
    picker,
    live,
    onSelect,
    event,
    onChoose,
  });

  const { sectionRef, error, snapshot } = live;
  const { blockedOpen, finalized, meetingMinutes, picking } = picker;

  return (
    <Panel
      ref={sectionRef}
      className="organizer-panel organizer-results-panel"
      data-results-status={snapshot.status}
      data-results-revision={snapshot.computedRevision ?? undefined}
      headingLevel={3}
      headingRef={headingRef}
      headingProps={{ tabIndex: -1 }}
      titleId="organizer-results-heading"
      title="Time Table"
      description={
        blockedOpen
          ? "Marking blocked times: click or drag on the calendar to block or open times, then save with the bar under the calendar."
          : finalized
            ? `Group availability for a ${meetingMinutes}-minute meeting. The meeting is finalized: reactivate the event to pick a different time.`
            : `Group availability for a ${meetingMinutes}-minute meeting. Pick a time on the calendar, or from Recommended times or Other times in Finalize, then confirm it there.`
      }
    >
      <div className="d-flex flex-column gap-3">
        <SnapshotStatus live={live} picker={picker} />

        {/* While a picker in Finalize is open, the calendar stays in view
            (pinned under the section nav where the screen has room), so
            what is pointed at or chosen below shows on it. */}
        <div
          className={`meeting-results${picking ? " meeting-results--picking" : ""}${pinned ? " meeting-results--pinned" : ""}`}
        >
          <AvailabilityCalendar
            picker={picker}
            event={event}
            selection={selection}
            onSelect={onSelect}
            live={live}
          />

          <SchedulingSteps
            event={event}
            picker={picker}
            setEvent={setEvent}
            getToken={getToken}
            selection={selection}
            finalizeHeadingRef={finalizeHeadingRef}
            onDeliveryRequest={onDeliveryRequest}
            live={live}
            navigation={navigation}
          />
        </div>

        {error && (
          <Alert variant="danger" role="alert">
            {error}
          </Alert>
        )}
      </div>
    </Panel>
  );
});
