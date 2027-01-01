// --- blocks (overlays drawn on the visible columns) ---------------------------

function rowOfIndex(column, index) {
  return column.slots.findIndex((slot) => slot.index === index);
}

/** Ranked windows that fall on the visible columns (weekly blocks repeat every week). */
/**
 * The ranked windows a results snapshot offers, as the API listed them. A
 * snapshot ranked before rule version 2 (served while it is recomputed, or
 * after a failed recompute) padded its list to ten with windows nobody can
 * attend; those are dropped here so they are never offered or outlined.
 */
export function rankedRecommendations(results) {
  const recommendations = Array.isArray(results?.recommendations)
    ? results.recommendations
    : [];
  if (Number(results?.recommendationBasis?.ruleVersion) >= 2)
    return recommendations;
  return recommendations.filter((recommendation) => {
    const score = Number(
      recommendation.weightedAvailability ?? recommendation.weightedScore,
    );
    return !(Number.isFinite(score) && score <= 0);
  });
}

export function recommendationBlocks(recommendations, columns, channel) {
  const blocks = [];
  (recommendations || []).forEach((recommendation) => {
    if (recommendation.channel !== channel) return;
    if (
      !Array.isArray(recommendation.slotIndices) ||
      !recommendation.slotIndices.length
    )
      return;
    const first = recommendation.slotIndices[0];
    columns.forEach((column, columnIndex) => {
      if (
        recommendation.groupKey &&
        column.groupKey !== recommendation.groupKey
      )
        return;
      const row = rowOfIndex(column, first);
      if (row < 0) return;
      blocks.push({
        key: `${recommendation.rank ?? first}:${column.key}`,
        rank: recommendation.rank ?? null,
        best: recommendation.rank === 1,
        columnIndex,
        row,
        span: recommendation.slotIndices.length,
        recommendation,
      });
    });
  });
  return blocks;
}

/** Where the selection sits on the visible columns, or null when it is elsewhere. */
export function selectionBlock(selection, columns) {
  if (!selection?.slotIndices?.length) return null;
  const first = selection.slotIndices[0];
  const startMs = Date.parse(selection.startsAt);
  for (let columnIndex = 0; columnIndex < columns.length; columnIndex += 1) {
    const column = columns[columnIndex];
    if (selection.groupKey && column.groupKey !== selection.groupKey) continue;
    const row = rowOfIndex(column, first);
    if (row < 0) continue;
    const boundary = column.boundaries[row];
    if (!boundary?.startsAt || Date.parse(boundary.startsAt) !== startMs)
      continue;
    return { columnIndex, row, span: selection.slotIndices.length };
  }
  return null;
}

/** The confirmed meeting's block on the visible columns (for finalized events). */
export function confirmedBlock(finalMeeting, columns) {
  if (!finalMeeting?.startsAt || !finalMeeting?.endsAt) return null;
  const startMs = Date.parse(finalMeeting.startsAt);
  const endMs = Date.parse(finalMeeting.endsAt);
  for (let columnIndex = 0; columnIndex < columns.length; columnIndex += 1) {
    const column = columns[columnIndex];
    const row = column.boundaries.findIndex(
      (boundary) =>
        boundary.startsAt && Date.parse(boundary.startsAt) === startMs,
    );
    if (row < 0) continue;
    let span = 0;
    for (let offset = row; offset < column.boundaries.length; offset += 1) {
      span += 1;
      const boundary = column.boundaries[offset];
      if (boundary.endsAt && Date.parse(boundary.endsAt) === endMs) {
        return {
          columnIndex,
          row,
          span,
          channel: finalMeeting.channel || null,
        };
      }
    }
  }
  return null;
}
