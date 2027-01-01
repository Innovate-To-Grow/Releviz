import { CalendarCheckIcon } from "@/components/ui/icons";

export function CalendarOverlays({
  preview,
  range,
  blocksView,
  highlightRank,
  previewWindow,
}) {
  const { focusColumnIndex, previewBlock, candidateBlock } = preview;
  const { maxRows } = range;
  const { blocks, confirmed, selected } = blocksView;

  return (
    <div className="meeting-calendar__overlays" aria-hidden="true">
      {focusColumnIndex >= 0 && (
        <div
          className="meeting-calendar__column-focus"
          style={{
            "--rv-cal-col": focusColumnIndex,
            "--rv-cal-span": maxRows,
          }}
        />
      )}
      {blocks.map((block) => (
        <div
          key={block.key}
          className={`meeting-calendar__block meeting-calendar__block--rank${block.best ? " meeting-calendar__block--best" : ""}${block.rank != null && block.rank === highlightRank ? " meeting-calendar__block--highlight" : ""}`}
          data-rank={block.rank ?? undefined}
          style={{
            "--rv-cal-col": block.columnIndex,
            "--rv-cal-row": block.row,
            "--rv-cal-span": block.span,
          }}
        >
          {block.rank != null && (
            <span className="meeting-calendar__rank">#{block.rank}</span>
          )}
        </div>
      ))}
      {confirmed && (
        <div
          className="meeting-calendar__block meeting-calendar__block--confirmed"
          style={{
            "--rv-cal-col": confirmed.columnIndex,
            "--rv-cal-row": confirmed.row,
            "--rv-cal-span": confirmed.span,
          }}
        >
          <span className="meeting-calendar__block-label">
            <CalendarCheckIcon />
            <span className="meeting-calendar__block-label-text">
              Confirmed
            </span>
          </span>
        </div>
      )}
      {previewBlock && (
        <div
          className="meeting-calendar__block meeting-calendar__block--preview"
          style={{
            "--rv-cal-col": previewBlock.columnIndex,
            "--rv-cal-row": previewBlock.row,
            "--rv-cal-span": previewBlock.span,
          }}
        />
      )}
      {candidateBlock && (
        <div
          className="meeting-calendar__block meeting-calendar__block--preview meeting-calendar__block--candidate"
          style={{
            "--rv-cal-col": candidateBlock.columnIndex,
            "--rv-cal-row": candidateBlock.row,
            "--rv-cal-span": candidateBlock.span,
          }}
        >
          {previewWindow.label && (
            <span className="meeting-calendar__block-label meeting-calendar__block-label--candidate">
              {previewWindow.label}
            </span>
          )}
        </div>
      )}
      {selected && (
        <div
          className="meeting-calendar__block meeting-calendar__block--selected"
          style={{
            "--rv-cal-col": selected.columnIndex,
            "--rv-cal-row": selected.row,
            "--rv-cal-span": selected.span,
          }}
        >
          <span className="meeting-calendar__block-label">Selected</span>
        </div>
      )}
    </div>
  );
}
