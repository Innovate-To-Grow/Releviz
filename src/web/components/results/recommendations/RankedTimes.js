import { TimeChip } from "@/components/results/recommendations/TimeChip";
import { BestIcon } from "@/components/ui/icons";

export function RankedTimes({
  entries,
  onChoose,
  onHighlight,
  focusedKey,
  mixed,
}) {
  return (
    <ol className="ranked-chips">
      {entries.map((entry) => {
        const { ChannelIcon } = entry;
        return (
          <li key={entry.key} className="ranked-chips__item">
            {/* Explicit spaces between the parts: a browser builds the
                accessible name from the inline text as is. */}
            <TimeChip
              className={`ranked-chip${entry.isBest ? " ranked-chip--best" : ""}`}
              selected={entry.selected}
              weighted={entry.weighted}
              description={`, ${entry.unweighted}% unweighted, ${entry.fully} fully available${mixed ? `, ${entry.channelLabel}` : ""}${entry.isBest ? ", best match" : ""}${entry.selected ? ", selected time" : ", choose this time"}`}
              onChoose={() => onChoose(entry.recommendation)}
              onPointerEnter={() => onHighlight?.(entry.key)}
              onPointerLeave={() => onHighlight?.(null)}
              onFocus={() => {
                focusedKey.current = entry.key;
                onHighlight?.(entry.key);
              }}
              onBlur={() => {
                focusedKey.current = null;
                onHighlight?.(null);
              }}
            >
              <span className="ranked-chip__rank">#{entry.rank}</span>{" "}
              {entry.isBest && (
                <span
                  className="ranked-chip__best icon-inline"
                  aria-hidden="true"
                >
                  <BestIcon />
                </span>
              )}
              <span className="ranked-chip__title">{entry.label}</span>{" "}
              {mixed && (
                <span
                  className="ranked-chip__channel icon-inline"
                  aria-hidden="true"
                >
                  <ChannelIcon />
                </span>
              )}
            </TimeChip>
          </li>
        );
      })}
    </ol>
  );
}
