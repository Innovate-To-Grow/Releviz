import { useMemo } from "react";
import {
  cellState,
  confirmedBlock,
  recommendationBlocks,
  selectionBlock,
} from "@/lib/meetingWindows";

// What the calendar draws while the recommended times are collapsed: nothing.
const NO_RECOMMENDATIONS = [];

export function useCalendarBlocks({
  showRankedWindows,
  range,
  channel,
  now,
  selection,
}) {
  const {
    painting,
    recommendations,
    columns,
    k,
    pickLocked,
    paintReadOnly,
    finalMeeting,
  } = range;

  // Ranked windows are drawn only while the recommended list is open, and only
  // where they can still be picked: an occurrence that has passed, or one a
  // daylight-saving change breaks (the API never suggests those), would put
  // a badge on a hatched block.
  const drawnRecommendations =
    showRankedWindows && !painting ? recommendations : NO_RECOMMENDATIONS;
  const blocks = useMemo(
    () =>
      recommendationBlocks(drawnRecommendations, columns, channel).filter(
        (block) =>
          cellState({
            column: columns[block.columnIndex],
            row: block.row,
            k,
            now,
          }) === "startable",
      ),
    [drawnRecommendations, columns, channel, k, now],
  );
  // The pick, the confirmed meeting and the hover preview are picker chrome:
  // none of them shows on the paint surface. With picking locked the pick
  // is not drawn either: it would sit on (and label over) the confirmed
  // meeting it became.
  const selected = useMemo(
    () =>
      !painting && !pickLocked && selection?.channel === channel
        ? selectionBlock(selection, columns)
        : null,
    [painting, pickLocked, selection, columns, channel],
  );
  const confirmed = useMemo(() => {
    // A read-only paint surface (finalized event) keeps the confirmed
    // meeting in view; an editable one clears the surface for painting.
    if (painting && !paintReadOnly) return null;
    const block = confirmedBlock(finalMeeting, columns);
    if (!block) return null;
    if (block.channel && block.channel !== channel) return null;
    return block;
  }, [painting, paintReadOnly, finalMeeting, columns, channel]);

  return { blocks, selected, confirmed };
}
