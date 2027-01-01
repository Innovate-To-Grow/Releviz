import { TimeChip } from "@/components/results/recommendations/TimeChip";
import { dayLabel } from "@/components/results/otherTimes/dayGroups";

// Arrow keys, Home and End move between the time chips, which share one
// Tab stop (as the calendar grid's cells do).
const TIME_CHIP_KEYS = {
  ArrowRight: 1,
  ArrowDown: 1,
  ArrowLeft: -1,
  ArrowUp: -1,
};

export function TimeList({
  entries,
  setTabKey,
  listRef,
  day,
  tabStop,
  choose,
  setFocusKey,
  focusedTime,
}) {
  const moveBetweenTimes = (keyDownEvent, entry) => {
    let index = null;
    if (keyDownEvent.key in TIME_CHIP_KEYS)
      index = entry.index + TIME_CHIP_KEYS[keyDownEvent.key];
    else if (keyDownEvent.key === "Home") index = 0;
    else if (keyDownEvent.key === "End") index = entries.length - 1;
    if (index == null) return;
    keyDownEvent.preventDefault();
    const next = entries[Math.max(0, Math.min(entries.length - 1, index))];
    setTabKey(next.key);
    listRef.current?.querySelectorAll("button")[next.index]?.focus();
  };

  return (
    <ol
      ref={listRef}
      role="list"
      className="ranked-chips other-times__chips"
      aria-label={`Start times on ${dayLabel(day.column)}`}
    >
      {entries.map((entry) => (
        <li key={entry.key} className="ranked-chips__item">
          {/* The visible start, then (for screen readers) the rest of
            the name: its end, the day, the rank, the action. */}
          <TimeChip
            className={`ranked-chip other-time-chip${entry.rank == null ? " ranked-chip--plain" : ""}${entry.chipShare === "0" ? " ranked-chip--nobody" : ""}`}
            selected={entry.selected}
            weighted={entry.chipShare}
            description={`, ${dayLabel(day.column)}${entry.rank != null ? `, recommended #${entry.rank}` : ""}${entry.selected ? ", selected time" : ", select this time"}`}
            tabIndex={entry === tabStop ? 0 : -1}
            onChoose={() => choose(entry)}
            onKeyDown={(keyDownEvent) => moveBetweenTimes(keyDownEvent, entry)}
            onPointerEnter={() => setFocusKey(entry.key)}
            onPointerLeave={() => setFocusKey(null)}
            onFocus={() => {
              focusedTime.current = { key: entry.key, index: entry.index };
              setFocusKey(entry.key);
              setTabKey(entry.key);
            }}
            onBlur={() => {
              focusedTime.current = null;
              setFocusKey(null);
            }}
          >
            {entry.rank != null && (
              <>
                <span className="ranked-chip__rank" aria-hidden="true">
                  #{entry.rank}
                </span>{" "}
              </>
            )}
            <span className="ranked-chip__title">{entry.start}</span>
            {entry.end && (
              <span className="visually-hidden">{`–${entry.end}`}</span>
            )}{" "}
          </TimeChip>
        </li>
      ))}
    </ol>
  );
}
