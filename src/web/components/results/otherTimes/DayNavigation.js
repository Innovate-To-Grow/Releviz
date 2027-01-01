import {
  CheckIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
} from "@/components/ui/icons";
import { formatDate } from "@/lib/meetingWindows";

export function DayNavigation({
  mixed,
  groups,
  weekly,
  atFirst,
  showDaysOf,
  groupIndex,
  group,
  atLast,
  channel,
  setDayKey,
  day,
  onChannelChange,
  dayGroupRef,
  pickedDayKey,
  setFocusKey,
  browseTo,
}) {
  return (
    <>
      {(mixed || groups.length > 1) && (
        <div className="other-times__controls">
          {groups.length > 1 && (
            <div
              role="group"
              aria-label={weekly ? "Week shown" : "Dates shown"}
              className="meeting-calendar__stepper other-times__stepper"
            >
              {/* Ends stay focusable (aria-disabled), so a keyboard user
                    reaching the first or last group keeps their place. */}
              <button
                type="button"
                className={`btn btn-outline-secondary app-btn${atFirst ? " other-times__step--end" : ""}`}
                aria-label="Earlier days"
                aria-disabled={atFirst}
                onClick={() => showDaysOf(groupIndex - 1)}
              >
                <span className="app-btn-icon" aria-hidden="true">
                  <ChevronLeftIcon />
                </span>
              </button>
              {/* The calendar moves with it and announces its own range. */}
              <span className="meeting-calendar__range-label">
                {group.label}
              </span>
              <button
                type="button"
                className={`btn btn-outline-secondary app-btn${atLast ? " other-times__step--end" : ""}`}
                aria-label="Later days"
                aria-disabled={atLast}
                onClick={() => showDaysOf(groupIndex + 1)}
              >
                <span className="app-btn-icon" aria-hidden="true">
                  <ChevronRightIcon />
                </span>
              </button>
            </div>
          )}
          {mixed && (
            <div
              role="group"
              aria-label="Format"
              className="btn-group other-times__format"
            >
              {[
                ["inperson", "In person"],
                ["virtual", "Virtual"],
              ].map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  className={`btn ${channel === key ? "btn-primary" : "btn-outline-secondary"}`}
                  aria-pressed={channel === key}
                  onClick={() => {
                    // Stay on the day shown (the calendar is there too).
                    setDayKey(day.column.key);
                    onChannelChange(key);
                  }}
                >
                  {label}
                </button>
              ))}
            </div>
          )}
        </div>
      )}
      <div
        ref={dayGroupRef}
        role="group"
        aria-label="Day"
        className="day-chips"
      >
        {group.days.map((entry) => {
          const active = entry === day;
          const picked = entry.column.key === pickedDayKey;
          return (
            <button
              key={entry.column.key}
              type="button"
              className={`day-chip${active ? " day-chip--active" : ""}${picked ? " day-chip--picked" : ""}`}
              aria-pressed={active}
              onClick={() => {
                setDayKey(entry.column.key);
                setFocusKey(null);
                browseTo(entry);
              }}
            >
              <span className="day-chip__weekday">
                {formatDate(entry.column.date, { weekday: "short" })}
              </span>{" "}
              <span className="day-chip__date">
                {formatDate(entry.column.date, {
                  month: "short",
                  day: "numeric",
                })}
              </span>
              {picked && (
                <>
                  <span className="day-chip__pick" aria-hidden="true">
                    <CheckIcon />
                  </span>
                  <span className="visually-hidden">
                    , has the selected time
                  </span>
                </>
              )}
            </button>
          );
        })}
      </div>
    </>
  );
}
