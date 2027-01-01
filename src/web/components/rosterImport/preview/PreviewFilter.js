import { summaryLine } from "@/components/rosterImport/state/summary";

const SHOW_OPTIONS = [
  ["all", "All rows"],
  ["needs_fix", "Needs fixing"],
  ["skipped", "Skipped"],
];

export function PreviewFilter({ sheet, preview, session }) {
  const { counts, showId } = sheet;
  const { show, changeShow } = preview;
  const { busy } = session;

  return (
    <>
      {" "}
      <div className="import-sheet__review-bar">
        <p className="import-sheet__summary mb-0">{summaryLine(counts)}</p>
        <div className="d-flex align-items-center gap-2">
          <label htmlFor={showId} className="mb-0 text-secondary">
            Show
          </label>
          <select
            id={showId}
            className="form-select form-select-sm w-auto"
            value={show}
            disabled={busy}
            onChange={(changeEvent) => changeShow(changeEvent.target.value)}
          >
            {SHOW_OPTIONS.map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </div>
      </div>
    </>
  );
}
