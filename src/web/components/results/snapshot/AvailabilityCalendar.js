import BlockedSlotsControls from "@/components/availability/BlockedSlotsEditor";
import MeetingCalendar from "@/components/schedule/MeetingCalendar";

// What the calendar says (to assistive technology) while it cannot pick.
const PICK_LOCK_FINALIZED =
  "The meeting is finalized. Reactivate the event to pick a different time.";

export function AvailabilityCalendar({
  picker,
  event,
  selection,
  onSelect,
  live,
}) {
  const {
    calendarRef,
    results,
    activeChannel,
    setChannel,
    rankedOpen,
    highlightRank,
    otherOpen,
    pickerPreview,
    pickerDay,
    blockedOpen,
    blockedDraft,
    finalized,
    closeBlockedTimes,
  } = picker;
  const { now } = live;

  return (
    <>
      {" "}
      <MeetingCalendar
        ref={calendarRef}
        event={event}
        results={results}
        channel={activeChannel}
        onChannelChange={setChannel}
        selection={selection}
        onSelect={onSelect}
        now={now}
        showRankedWindows={rankedOpen}
        highlightRank={rankedOpen ? highlightRank : null}
        previewWindow={otherOpen ? pickerPreview : null}
        focusColumn={otherOpen ? pickerDay : null}
        blockedEditing={blockedOpen ? blockedDraft.surface : null}
        pickLock={finalized ? PICK_LOCK_FINALIZED : null}
      />
      {/* While painting, the brush and Save sit right under the calendar
              and stay pinned to the bottom of the screen while the calendar
              is taller than it, so the tools never drift away from the
              surface being painted. */}
      {blockedOpen && (
        <div
          className="time-table__paint-bar"
          role="region"
          aria-label="Blocked times tools"
        >
          <BlockedSlotsControls
            draft={blockedDraft}
            onDone={closeBlockedTimes}
          />
        </div>
      )}
    </>
  );
}
