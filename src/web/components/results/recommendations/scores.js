import { GroupIcon, VirtualIcon } from "@/components/ui/icons";
import { selectionMatchesRecommendation } from "@/lib/meetingWindows";
import { formatInTimezone } from "@/components/results/overview/eventPresentation";

export function recommendationKey(recommendation, index) {
  return (
    recommendation.id ||
    `${recommendation.channel || "channel"}:${recommendation.suggestedStartsAt || recommendation.startsAt || recommendation.slotIndex || index}`
  );
}

export function percentOf(value) {
  const percent = Number((Number(value) * 100).toFixed(0));
  return Number.isFinite(percent) ? Math.min(100, Math.max(0, percent)) : 0;
}

// A share as the chips print it: a ranked window always has someone free,
// so a share that rounds to 0 reads "<1", never "0".
export function shareOf(value) {
  const percent = percentOf(value);
  return percent === 0 && Number(value) > 0 ? "<1" : String(percent);
}

// A share the API found below `limit` (the floor). Whole percents can round
// it up to the floor's own figure, and so to a listed chip's; one decimal,
// rounded down, keeps it visibly under.
export function shareBelow(value, limit) {
  if (percentOf(value) < percentOf(limit)) return shareOf(value);
  return (Math.floor(Number(value) * 1000) / 10).toFixed(1);
}

export function defaultChannel(event) {
  return event?.mode === "virtual" ? "virtual" : "inperson";
}

export function recommendationEntries({ recommendations, selection, event }) {
  // One entry per candidate; the chips show rank, window and weighted
  // share, and the detail line under them spells out the rest for the chip
  // under the pointer or focus, else the selected one, else the best.
  const entries = recommendations.map((recommendation, index) => {
    const startsAt =
      recommendation.suggestedStartsAt || recommendation.startsAt;
    const endsAt = recommendation.suggestedEndsAt || recommendation.endsAt;
    return {
      key: recommendationKey(recommendation, index),
      rank: recommendation.rank || index + 1,
      recommendation,
      selected: selectionMatchesRecommendation(selection, recommendation),
      weighted: shareOf(
        recommendation.weightedAvailability ??
          recommendation.weightedScore ??
          0,
      ),
      unweighted: shareOf(
        recommendation.unweightedAvailability ??
          recommendation.unweightedScore ??
          0,
      ),
      fully: recommendation.fullyAvailableParticipantTotal || 0,
      label:
        recommendation.label ||
        (startsAt
          ? formatInTimezone(startsAt, event.timezone)
          : "Recommended time"),
      timeRange:
        startsAt && endsAt
          ? `${formatInTimezone(startsAt, event.timezone)} – ${formatInTimezone(endsAt, event.timezone)}`
          : null,
      channelLabel:
        recommendation.channel === "virtual" ? "Virtual" : "In person",
      ChannelIcon:
        recommendation.channel === "virtual" ? VirtualIcon : GroupIcon,
      isBest: index === 0,
    };
  });

  return entries;
}
