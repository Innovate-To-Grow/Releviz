import StatusBadge from "@/components/feedback/StatusBadge";
import { BestIcon, SuccessIcon } from "@/components/ui/icons";

// Illustrative heatmap for the hero: five weekday columns, four morning rows,
// with the strongest overlap (5 of 5) landing on Tuesday at 11 AM.
const PREVIEW_DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri"];

const PREVIEW_ROWS = [
  { time: "9 AM", overlaps: [2, 3, 1, 2, 2] },
  { time: "10 AM", overlaps: [3, 4, 3, 2, 3] },
  { time: "11 AM", overlaps: [3, 5, 4, 3, 2] },
  { time: "12 PM", overlaps: [2, 3, 2, 1, 2] },
];

// `.home-preview-grid` (scheduling.css) reads this custom property for its
// weekday column count, so the layout stays in step with PREVIEW_DAYS.
const PREVIEW_GRID_STYLE = { "--rv-preview-columns": PREVIEW_DAYS.length };

// One time row of the preview heatmap: the label cell plus one overlap cell
// per weekday. Rendered as siblings so the CSS grid places them directly.
function PreviewRow({ row }) {
  return (
    <>
      <span>{row.time}</span>
      {row.overlaps.map((overlap, index) => (
        <i
          key={`${row.time}-${PREVIEW_DAYS[index]}`}
          className={`overlap-${overlap}`}
        ></i>
      ))}
    </>
  );
}

export function AvailabilityPreview() {
  return (
    <aside
      className="card home-preview"
      aria-label="Example group availability"
    >
      <div className="card-body">
        <div className="d-flex flex-wrap align-items-start justify-content-between gap-2 mb-3">
          <div className="min-w-0">
            <p className="fw-semibold mb-0">Project kickoff</p>
            <span className="text-secondary small">5 people responded</span>
          </div>
          <StatusBadge status="success" dot={false}>
            <span className="icon-inline" aria-hidden="true">
              <SuccessIcon />
            </span>
            Live
          </StatusBadge>
        </div>

        <div
          className="home-preview-grid"
          aria-hidden="true"
          style={PREVIEW_GRID_STYLE}
        >
          <span></span>
          {PREVIEW_DAYS.map((day) => (
            <strong key={day}>{day}</strong>
          ))}
          {PREVIEW_ROWS.map((row) => (
            <PreviewRow key={row.time} row={row} />
          ))}
        </div>

        {/* The legend explains the decorative heatmap above (how many
                    of the five people are free), so it is decorative too. */}
        <div
          className="home-preview-legend d-flex align-items-center gap-2 mt-3 small text-secondary"
          aria-hidden="true"
        >
          <span>Fewer free</span>
          <span className="home-preview-scale d-inline-flex gap-1">
            {[1, 2, 3, 4, 5].map((overlap) => (
              <i key={overlap} className={`overlap-${overlap}`}></i>
            ))}
          </span>
          <span>Everyone free</span>
        </div>

        <p className="d-flex align-items-center gap-2 mt-3 mb-0 home-preview-result">
          <span className="icon-inline text-primary" aria-hidden="true">
            <BestIcon />
          </span>
          <span>
            <strong>Best overlap:</strong> Tuesday at 11:00 AM
          </span>
        </p>
      </div>
    </aside>
  );
}
