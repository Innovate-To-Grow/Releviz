export function ToggleChip({ label, active, onClick }) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={`btn btn-sm chip-toggle ${active ? "btn-primary" : "btn-outline-secondary"}`}
    >
      {label}
    </button>
  );
}

export function LabelRow({ children }) {
  return <span className="form-label d-block">{children}</span>;
}

export function FieldError({ id, message }) {
  if (!message) return null;

  return (
    <div
      id={id}
      className="invalid-feedback d-block create-event-field-error"
      role="alert"
    >
      {message}
    </div>
  );
}

export function controlClass(base, invalid) {
  return invalid ? `${base} is-invalid` : base;
}
