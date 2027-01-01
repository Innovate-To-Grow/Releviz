// Numbered heading block shared by every settings section. Inside a
// <summary> the copy is muted by `.disclosure__summary-copy p`, so the
// description only needs the secondary color when it stands alone.
export function SectionIntro({
  index,
  title,
  titleId,
  titleClassName = "",
  inSummary = false,
  children,
}) {
  return (
    <div
      className={
        inSummary
          ? "disclosure__summary-copy d-flex align-items-start gap-3"
          : "d-flex align-items-start gap-3 mb-3"
      }
    >
      <span className="section-index" aria-hidden="true">
        {index}
      </span>
      <div className="min-w-0">
        <h2 id={titleId} className={`h4 mb-1 ${titleClassName}`.trim()}>
          {title}
        </h2>
        <p className={inSummary ? "mb-0" : "text-secondary mb-0"}>{children}</p>
      </div>
    </div>
  );
}
