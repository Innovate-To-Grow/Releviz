import { useEffect, useRef } from "react";
import EmptyState from "@/components/feedback/EmptyState";
import { ResultsIcon } from "@/components/ui/icons";
import {
  recommendationKey,
  recommendationEntries,
} from "@/components/results/recommendations/scores";
import {
  emptyRankingCopy,
  recommendedTimesHint,
  recommendedTimesIntro,
} from "@/components/results/recommendations/rankingSummary";
import { TimeTableSection } from "@/components/results/overview/TimeTableSection";
import { RankedTimes } from "@/components/results/recommendations/RankedTimes";

/**
 * Recommended times: the API's ranked windows, nested in the Finalize step
 * as the quick way to pick. Collapsed by default; while it is open the
 * calendar outlines the recommended times too (`open` is owned by the panel
 * for that reason, and closing Finalize closes it).
 */
export function RecommendedTimesSection({
  event,
  recommendations,
  basis = null,
  meetingMinutes,
  selection,
  loading,
  refreshing,
  open,
  onToggle,
  onChoose,
  onHighlight,
  highlightKey = null,
}) {
  const count = recommendations.length;
  const mixed = event.mode === "mixed";
  // The chip with keyboard focus, by key. Choosing a time keeps focus on its
  // chip; React keeps it there when a live update only re-ranks the list,
  // but a chip that leaves the list takes focus with it, so focus goes to
  // the list's summary instead of the page.
  const focusedKey = useRef(null);
  useEffect(() => {
    const key = focusedKey.current;
    if (!key) return;
    if (
      recommendations.some(
        (recommendation, index) =>
          recommendationKey(recommendation, index) === key,
      )
    )
      return;
    focusedKey.current = null;
    onHighlight?.(null);
    const active = document.activeElement;
    if (!active || active === document.body)
      document.querySelector("#organizer-recommended-times > summary")?.focus();
  }, [recommendations, onHighlight]);
  const entries = recommendationEntries({ recommendations, selection, event });
  const empty = emptyRankingCopy({
    basis,
    meetingMinutes,
    slotMinutes: event.slotMinutes,
  });
  const detailed =
    entries.find((entry) => entry.key === highlightKey) ||
    entries.find((entry) => entry.selected) ||
    entries[0];
  return (
    <TimeTableSection
      id="organizer-recommended-times"
      className="organizer-recommended-times time-table__section--nested"
      headingId="organizer-recommended-times-heading"
      headingLevel={5}
      title="Recommended times"
      hint={recommendedTimesHint({
        event,
        recommendations,
        basis,
        meetingMinutes,
        loading,
        refreshing,
      })}
      open={open}
      onToggle={onToggle}
    >
      {count > 0 ? (
        <>
          <p className="ranked-chips__intro text-secondary small mb-0">
            {recommendedTimesIntro({ basis, count, meetingMinutes, mixed })}
          </p>
          <RankedTimes
            entries={entries}
            onChoose={onChoose}
            onHighlight={onHighlight}
            focusedKey={focusedKey}
            mixed={mixed}
          />
          {detailed && (
            <p
              className="ranked-chips__detail text-secondary small mb-0"
              data-rank={detailed.rank}
            >
              <strong>
                #{detailed.rank} {detailed.label}
              </strong>
              {[
                detailed.timeRange,
                `${detailed.weighted}% weighted`,
                `${detailed.unweighted}% unweighted`,
                `${detailed.fully} fully available`,
                mixed ? detailed.channelLabel : null,
              ]
                .filter(Boolean)
                .map((part) => ` · ${part}`)
                .join("")}
            </p>
          )}
        </>
      ) : loading || refreshing ? (
        <EmptyState
          headingLevel={6}
          className="organizer-empty-state organizer-empty-state--loading"
          icon={
            <span
              className="spinner-border spinner-border-sm"
              aria-hidden="true"
            />
          }
          title="Calculating recommendations"
        >
          <p className="mb-0">
            Recommendations will appear here as responses arrive.
          </p>
        </EmptyState>
      ) : (
        <EmptyState
          headingLevel={6}
          className="organizer-empty-state"
          icon={<ResultsIcon />}
          title={empty.title}
        >
          <p className="mb-0">{empty.body}</p>
        </EmptyState>
      )}
    </TimeTableSection>
  );
}
