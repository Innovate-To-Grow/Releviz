import { BlockedTimesSection } from "@/components/results/overview/BlockedTimesSection";
import { FinalizeScalePanel } from "@/components/results/finalize/FinalizeScalePanel";
import { RecommendedTimesSection } from "@/components/results/recommendations/RecommendedTimesSection";
import { OtherTimesSection } from "@/components/results/otherTimes/OtherTimesSection";

// What Finalize's empty state asks for: where a time can come from, or why
// none can.
function finalizePrompt({ pickable, recommendedCount }) {
  if (pickable.k < 1)
    return "No time can be picked until the meeting length divides into the slot length. Edit the event to fix it.";
  if (pickable.days.length === 0)
    return "No upcoming time can start. Edit the event's schedule or unblock times to add one.";
  return recommendedCount > 0
    ? "Pick a time on the calendar, or choose a recommended or other time above."
    : "Pick a time on the calendar, or choose one under Other times above.";
}

export function SchedulingSteps({
  event,
  picker,
  setEvent,
  getToken,
  selection,
  finalizeHeadingRef,
  onDeliveryRequest,
  live,
  navigation,
}) {
  const {
    blockedDraft,
    blockedOpen,
    setBlockedOpen,
    recommendations,
    pickable,
    closeRecommendedWithFinalize,
    finalized,
    results,
    meetingMinutes,
    rankedOpen,
    setRankedOpen,
    setHighlightKey,
    highlightKey,
    activeChannel,
    setChannel,
    otherOpen,
    setOtherOpen,
    setPickerPreview,
    setPickerDay,
  } = picker;
  const { loading, snapshot } = live;
  const { handleChoose, handlePick, handleBrowse } = navigation;

  return (
    <div className="time-table__sections">
      <BlockedTimesSection
        event={event}
        draft={blockedDraft}
        open={blockedOpen}
        onToggle={setBlockedOpen}
      />
      <FinalizeScalePanel
        event={event}
        setEvent={setEvent}
        getToken={getToken}
        selection={selection}
        headingRef={finalizeHeadingRef}
        onDeliveryRequest={onDeliveryRequest}
        recommendedCount={recommendations.length}
        emptyPrompt={finalizePrompt({
          pickable,
          recommendedCount: recommendations.length,
        })}
        onOpenChange={closeRecommendedWithFinalize}
        picker={
          finalized ? null : (
            <>
              <RecommendedTimesSection
                event={event}
                recommendations={recommendations}
                basis={results?.recommendationBasis || null}
                meetingMinutes={meetingMinutes}
                selection={selection}
                loading={loading}
                refreshing={snapshot.status === "refreshing"}
                open={rankedOpen}
                onToggle={setRankedOpen}
                onChoose={handleChoose}
                onHighlight={setHighlightKey}
                highlightKey={highlightKey}
              />
              <OtherTimesSection
                event={event}
                results={results}
                recommendations={recommendations}
                channel={activeChannel}
                onChannelChange={setChannel}
                pickable={pickable}
                meetingMinutes={meetingMinutes}
                selection={selection}
                open={otherOpen}
                onToggle={setOtherOpen}
                onPick={handlePick}
                onPreview={setPickerPreview}
                onDayShown={setPickerDay}
                onBrowse={handleBrowse}
              />
            </>
          )
        }
      />
    </div>
  );
}
