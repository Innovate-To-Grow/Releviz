const FIELDS = [
  { key: "name", label: "Name", required: true },
  { key: "email", label: "Email", required: true },
  { key: "group", label: "Group" },
  { key: "phone", label: "Phone" },
  { key: "weight", label: "Weight" },
  { key: "included", label: "Included" },
];

export function ColumnMapping({ sheet, session }) {
  const {
    sampleRowNumber,
    mapping,
    selectColumn,
    headers,
    sampleFor,
    defaultGroupHelpId,
    defaults,
    setDefaults,
    includedDefaultId,
  } = sheet;
  const { busy } = session;

  return (
    <div className="table-shell">
      <div className="table-responsive">
        <table className="table table-sm align-middle import-sheet__fields mb-0">
          <caption className="visually-hidden">
            Fields and the columns that fill them
          </caption>
          <thead>
            <tr>
              <th scope="col">Field</th>
              <th scope="col">Column in your sheet</th>
              <th scope="col">Row {sampleRowNumber} shows</th>
              <th scope="col">If the cell is empty or there is no column</th>
            </tr>
          </thead>
          <tbody>
            {FIELDS.map(({ key, label, required }) => (
              <tr key={key}>
                <th scope="row" className="import-sheet__field">
                  {label}
                  {required ? " *" : ""}
                </th>
                <td>
                  <select
                    className="form-select form-select-sm"
                    aria-label={`Column for ${label}`}
                    value={mapping[key] || ""}
                    disabled={busy}
                    onChange={(changeEvent) =>
                      selectColumn(key, changeEvent.target.value)
                    }
                  >
                    <option value="">No column</option>
                    {headers.map((header, index) => (
                      <option key={`${index}:${header}`} value={String(index)}>
                        {header || `Column ${index + 1}`}
                      </option>
                    ))}
                  </select>
                </td>
                <td className="import-sheet__sample">{sampleFor(key)}</td>
                <td className="import-sheet__fallback">
                  {key === "name" && "—"}
                  {key === "email" && "No email: you enter their schedule"}
                  {key === "phone" && "Left blank"}
                  {key === "group" &&
                    (mapping.group ? (
                      "No group"
                    ) : (
                      <div className="import-sheet__default-group">
                        <input
                          className="form-control form-control-sm"
                          aria-label="Default group"
                          aria-describedby={defaultGroupHelpId}
                          placeholder="Everyone goes into…"
                          value={defaults.group}
                          disabled={busy}
                          onChange={(changeEvent) =>
                            setDefaults((current) => ({
                              ...current,
                              group: changeEvent.target.value,
                            }))
                          }
                        />
                        <div id={defaultGroupHelpId} className="form-text">
                          Blank = no group. ALL = every group. Separate several
                          names with ; or ,
                        </div>
                      </div>
                    ))}
                  {key === "weight" && (
                    <div className="d-flex align-items-center gap-2">
                      <span>Weight</span>
                      <input
                        type="number"
                        className="form-control form-control-sm import-sheet__default-weight"
                        aria-label="Default weight"
                        min="0"
                        max="1"
                        step="0.05"
                        value={defaults.weight}
                        disabled={busy}
                        onChange={(changeEvent) =>
                          setDefaults((current) => ({
                            ...current,
                            weight: changeEvent.target.value,
                          }))
                        }
                      />
                    </div>
                  )}
                  {key === "included" && (
                    <div className="form-check mb-0">
                      <input
                        id={includedDefaultId}
                        className="form-check-input"
                        type="checkbox"
                        checked={Boolean(defaults.included)}
                        disabled={busy}
                        onChange={(changeEvent) =>
                          setDefaults((current) => ({
                            ...current,
                            included: changeEvent.target.checked,
                          }))
                        }
                      />
                      <label
                        className="form-check-label"
                        htmlFor={includedDefaultId}
                      >
                        Counted in results
                      </label>
                    </div>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
