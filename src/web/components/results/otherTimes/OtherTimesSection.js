import { useTimePicker } from "@/components/results/otherTimes/useTimePicker";
import { OTHER_TIMES_WEEKS } from "@/components/results/otherTimes/useStartableDays";
import { DayNavigation } from "@/components/results/otherTimes/DayNavigation";
import { TimeList } from "@/components/results/otherTimes/TimeList";
import { dayLabel } from "@/components/results/otherTimes/dayGroups";
import { TimeTableSection } from "@/components/results/overview/TimeTableSection";

/**
 * Other times: any open meeting time, recommended or not, picked by clicking
 * inside Finalize, the same way as Recommended times: a day (a week, or a
 * calendar page of dates, at a time), then one of its start times as a
 * chip. The times are the windows the calendar lets the organizer pick
 * (`pickable` comes from useStartableDays). A click selects the time like a
 * calendar pick and shows it on the calendar; the chip turns pressed, keeps
 * focus, and the pick is announced. While it is open the calendar shows
 * what it is choosing: `onDayShown(columnKey)` highlights the day listed
 * (null when closed), `onBrowse(target)` takes the calendar to a day the
 * organizer opens here (their own actions only, never a data change), and
 * `onPreview(window)` draws the time under the pointer or focus.
 */
export function OtherTimesSection({
  event,
  results,
  recommendations,
  channel,
  onChannelChange,
  pickable,
  meetingMinutes,
  selection,
  open,
  onToggle,
  onPick,
  onPreview,
  onDayShown,
  onBrowse,
}) {
  const {
    setDayKey,
    setFocusKey,
    setTabKey,
    announcement,
    listRef,
    dayGroupRef,
    focusedTime,
    timeZone,
    mixed,
    k,
    weekly,
    total,
    groups,
    pickedDayKey,
    day,
    groupIndex,
    group,
    entries,
    tabStop,
    detailed,
    browseTo,
    toggle,
    choose,
    showDaysOf,
  } = useTimePicker({
    selection,
    event,
    pickable,
    channel,
    open,
    results,
    recommendations,
    onDayShown,
    onPreview,
    onBrowse,
    onToggle,
    onPick,
  });

  let body = null;
  if (!open) {
    // Nothing until it opens, so no stale message shows while it opens.
  } else if (k < 1) {
    body = (
      <p className="text-secondary small mb-0">
        The meeting length does not divide into the slot length, so no time can
        be picked. Edit the event to fix the duration.
      </p>
    );
  } else if (!day) {
    body = (
      <p className="text-secondary small mb-0">
        {weekly
          ? `No ${meetingMinutes}-minute time can start in the next ${OTHER_TIMES_WEEKS} weeks.`
          : `No upcoming ${meetingMinutes}-minute time can start.`}
      </p>
    );
  } else {
    const atFirst = groupIndex <= 0;
    const atLast = groupIndex >= groups.length - 1;
    body = (
      <>
        <p className="ranked-chips__intro text-secondary small mb-0">
          {weekly
            ? `Any open time in the next ${OTHER_TIMES_WEEKS} weeks, recommended or not (the calendar reaches further).`
            : "Any open time the calendar lets you pick, recommended or not."}{" "}
          Choose a day, then click a start time: each starts a {meetingMinutes}
          -minute meeting. Recommended times show their exact weighted share;
          any other shows up to its lowest slot&apos;s, since people must be
          free for all of it. Times are in {timeZone}.
        </p>
        <DayNavigation
          mixed={mixed}
          groups={groups}
          weekly={weekly}
          atFirst={atFirst}
          showDaysOf={showDaysOf}
          groupIndex={groupIndex}
          group={group}
          atLast={atLast}
          channel={channel}
          setDayKey={setDayKey}
          day={day}
          onChannelChange={onChannelChange}
          dayGroupRef={dayGroupRef}
          pickedDayKey={pickedDayKey}
          setFocusKey={setFocusKey}
          browseTo={browseTo}
        />
        <TimeList
          entries={entries}
          setTabKey={setTabKey}
          listRef={listRef}
          day={day}
          tabStop={tabStop}
          choose={choose}
          setFocusKey={setFocusKey}
          focusedTime={focusedTime}
        />
        {detailed && (
          <p className="ranked-chips__detail text-secondary small mb-0">
            <strong>
              {dayLabel(day.column)} {detailed.times}
            </strong>
            {[
              detailed.share ? `${detailed.share} weighted` : null,
              detailed.rank != null ? `recommended #${detailed.rank}` : null,
            ]
              .filter(Boolean)
              .map((part) => ` · ${part}`)
              .join("")}
          </p>
        )}
      </>
    );
  }

  return (
    <TimeTableSection
      id="organizer-other-times"
      className="organizer-other-times time-table__section--nested"
      headingId="organizer-other-times-heading"
      headingLevel={5}
      title="Other times"
      hint={
        k < 1
          ? "The meeting length does not fit the slots"
          : total === 0
            ? weekly
              ? `No open time in the next ${OTHER_TIMES_WEEKS} weeks`
              : "No upcoming open time"
            : `${total} open time${total === 1 ? "" : "s"}${weekly ? ` in the next ${OTHER_TIMES_WEEKS} weeks` : ""} · recommended or not`
      }
      open={open}
      onToggle={toggle}
    >
      {body}
      <p className="visually-hidden" role="status">
        {`${announcement.text}${announcement.count % 2 ? "\u00a0" : ""}`}
      </p>
    </TimeTableSection>
  );
}
