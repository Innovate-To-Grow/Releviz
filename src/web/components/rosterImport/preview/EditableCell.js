export function EditableCell({
  row,
  label,
  field,
  busy,
  rowDraftValue,
  updateRowDraft,
  saveRowDraft,
  children,
  ...props
}) {
  const weight = field === "weight";
  const original = weight ? (row.weight ?? 1) : row[field] || "";
  return (
    <td>
      <input
        className="form-control form-control-sm"
        aria-label={label + " for row " + row.rowNumber}
        {...props}
        value={rowDraftValue(row, field, original)}
        disabled={busy}
        onChange={(e) => updateRowDraft(row.id, field, e.target.value)}
        onBlur={(e) =>
          void saveRowDraft(
            row,
            field,
            weight ? Number(e.target.value) : e.target.value,
            weight ? Number(original) : original,
          )
        }
      />
      {children}
    </td>
  );
}
