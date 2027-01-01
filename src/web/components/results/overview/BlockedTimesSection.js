import { countBlockedSlots } from "@/components/results/overview/eventPresentation";
import { TimeTableSection } from "@/components/results/overview/TimeTableSection";

/**
 * Blocked times: the first step under the Time Table calendar. While it is
 * open the calendar is the paint surface for `draft` (see
 * `useBlockedSlotsDraft`) and the panel shows the brush, the feedback and
 * Save in a bar pinned under the calendar; the step itself explains the
 * mode. The panel owns `open` because the calendar's mode follows it.
 */
export function BlockedTimesSection({ event, draft, open, onToggle }) {
  const blockedCount = countBlockedSlots(event.blockedSlots);
  return (
    <TimeTableSection
      id="organizer-blocked-times"
      className="organizer-blocked-times"
      headingId="organizer-blocked-times-heading"
      title="Blocked times"
      hint={
        <>
          {blockedCount} slots blocked
          {draft.dirty && <span> · unsaved changes</span>}
        </>
      }
      open={open}
      onToggle={onToggle}
    >
      <p className="text-secondary mb-0">
        While this step is open, paint on the calendar above to mark the parts
        of each day that are not available for this event. Participants see
        these times greyed out. The brush and Save stay in the bar under the
        calendar.
      </p>
    </TimeTableSection>
  );
}
