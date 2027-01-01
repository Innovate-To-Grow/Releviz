import { CheckIcon } from "@/components/ui/icons";

export function TimeChip({
  children,
  className,
  selected,
  weighted,
  description,
  onChoose,
  onBlur,
  ...props
}) {
  return (
    <button
      {...props}
      type="button"
      className={`${className}${selected ? " ranked-chip--selected" : ""}`}
      aria-pressed={selected}
      onClick={(event) => {
        // WebKit does not focus a clicked button. Keep keyboard navigation
        // anchored to the chosen time even when the calendar changes pages.
        event.currentTarget.focus({ preventScroll: true });
        onChoose();
      }}
      onBlur={(event) => {
        // Each list restores focus itself if an update removes this chip.
        if (event.currentTarget.isConnected) onBlur();
      }}
    >
      {children}
      {weighted != null && (
        <span className="ranked-chip__share">
          {weighted}%<span className="visually-hidden"> weighted</span>
        </span>
      )}
      {selected && (
        <span className="ranked-chip__check icon-inline" aria-hidden="true">
          <CheckIcon />
        </span>
      )}
      <span className="visually-hidden">{description}</span>
    </button>
  );
}
