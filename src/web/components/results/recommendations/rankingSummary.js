import { formatInTimezone } from "@/components/results/overview/eventPresentation";
import {
  shareBelow,
  percentOf,
} from "@/components/results/recommendations/scores";

// Why the ranked list is empty, keyed by the API's recommendation status:
// the collapsed hint, then the empty state's title and body.
export function emptyRankingCopy({ basis, meetingMinutes, slotMinutes }) {
  switch (basis?.status) {
    case "no_viable_windows":
      return {
        hint: "No time works yet",
        title: "No time works yet",
        body: `${
          basis.zeroWeightOnlyAvailability
            ? `No upcoming ${meetingMinutes}-minute window has anyone with a weight above 0 free for all of it. Some times suit only people weighted 0, who don't count toward the recommendations.`
            : `No upcoming ${meetingMinutes}-minute window has anyone free for all of it.`
        } Ask for more availability, unblock times, or shorten the meeting.`,
      };
    case "no_weighted_responses":
      return {
        hint: "No weighted responses yet",
        title: "No one who counts has responded",
        body: "Everyone counted in the results so far has weight 0, so no time is recommended. Recommendations appear once someone with a weight above 0 is counted.",
      };
    case "no_future_slots":
      return {
        hint: "No upcoming times",
        title: "No upcoming times",
        body: `No upcoming open stretch fits a ${meetingMinutes}-minute meeting: the configured times have passed, are blocked, or leave gaps that are too short.`,
      };
    case "invalid_duration":
      return {
        hint: "Meeting length doesn't fit",
        title: "Meeting length doesn't fit",
        body: `The meeting length must be a whole number of ${slotMinutes}-minute slots.`,
      };
    case "waiting_for_submissions":
      return {
        hint: "Waiting for responses",
        title: "Waiting for responses",
        body: "Recommendations appear once someone included in the results submits availability.",
      };
    default:
      return {
        hint: "No recommendation yet",
        title: "No recommendation yet",
        body: "No valid meeting window is available yet.",
      };
  }
}

// How many windows qualified before the list's ceiling (v2 snapshots).
function qualifyingTotal(basis, count) {
  const total = Number(basis?.qualifyingWindowTotal);
  return Number.isFinite(total) && total > count ? total : count;
}

// The one-line state of the recommended times, shown while collapsed.
export function recommendedTimesHint({
  event,
  recommendations,
  basis,
  meetingMinutes,
  loading,
  refreshing,
}) {
  const count = recommendations.length;
  const best = recommendations[0];
  const bestLabel = best
    ? best.label ||
      (best.suggestedStartsAt || best.startsAt
        ? formatInTimezone(
            best.suggestedStartsAt || best.startsAt,
            event.timezone,
          )
        : "")
    : "";
  if (count > 0) {
    const total = qualifyingTotal(basis, count);
    return `${count}${total > count ? ` of ${total}` : ""} recommended${bestLabel ? ` · best ${bestLabel}` : ""}`;
  }
  return loading || refreshing
    ? "Calculating recommendations"
    : emptyRankingCopy({
        basis,
        meetingMinutes,
        slotMinutes: event.slotMinutes,
      }).hint;
}

// What the list holds and why it ends where it does (v2 snapshots only;
// an older snapshot is on screen just until its recompute lands).
export function recommendedTimesIntro({ basis, count, meetingMinutes, mixed }) {
  const pointer =
    "Point at one to find it on the calendar; click one to select it.";
  if (!(Number(basis?.ruleVersion) >= 2))
    return `The calendar outlines every recommended time. ${pointer}`;
  const sentences = [
    `We recommend times someone can attend for the whole ${meetingMinutes} minutes, at least half as available as the best, never overlapping${mixed ? " in the same format" : ""}.`,
    `Shares count each person for the whole ${meetingMinutes} minutes, so they can be lower than the calendar's per-slot shading.`,
  ];
  const total = qualifyingTotal(basis, count);
  // Where to look when the list stops short of what the organizer wants.
  const others = "Other times below lists every open time.";
  if (basis.listEnd === "limit")
    sentences.push(`Showing the top ${count} of ${total}. ${others}`);
  else if (
    basis.listEnd === "belowFloor" &&
    basis.nextWeightedAvailability != null
  )
    sentences.push(
      `The next option drops to ${shareBelow(basis.nextWeightedAvailability, basis.weightedAvailabilityFloor)}% weighted, under half of the best. ${others}`,
    );
  else if (basis.listEnd === "noMoreWindows")
    sentences.push(
      count === 1
        ? "Every other upcoming time overlaps this one or scores 0% weighted."
        : "Every other upcoming time overlaps one of these or scores 0% weighted.",
    );
  // Judged on the share the best chip prints, so the two never disagree.
  if (percentOf(basis.bestWeightedAvailability) < 50)
    sentences.push(
      count === 1
        ? "No time suits even half of the weighted group; this is the closest."
        : "No time suits even half of the weighted group; these are the closest.",
    );
  sentences.push(pointer);
  return sentences.join(" ");
}
