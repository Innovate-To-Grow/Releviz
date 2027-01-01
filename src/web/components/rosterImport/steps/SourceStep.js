import FormField from "@/components/ui/FormField";
import { count } from "@/components/rosterImport/state/summary";
import { SOURCE_TABS } from "@/components/rosterImport/steps/phases";

const PASTE_PREVIEW_ROWS = 6;

function PastePreview({ table }) {
  if (!table.rows.length) {
    return (
      <p className="import-sheet__paste-empty text-secondary mb-0">
        Paste rows to see a preview.
      </p>
    );
  }
  const preview = table.rows.slice(0, PASTE_PREVIEW_ROWS);
  const columns = Array.from({ length: table.columns }, (_, index) => index);
  return (
    <div className="import-sheet__paste-preview">
      <p className="mb-2 small text-secondary">
        Found {count(table.rows.length, "row")} and{" "}
        {count(table.columns, "column")}
      </p>
      <div className="table-shell">
        <div className="table-responsive">
          <table
            className="table table-sm table-borderless mb-0"
            aria-label="Pasted preview"
          >
            <tbody>
              {preview.map((row, rowIndex) => (
                <tr key={rowIndex}>
                  {columns.map((column) => (
                    <td key={column} className="font-monospace">
                      {row[column] ?? ""}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

export function SourceStep({ source, session }) {
  const {
    sourceType,
    sourceTabsId,
    sourceTabRefs,
    selectSourceType,
    handleSourceTabKeyDown,
    setFile,
    pastedText,
    setPastedText,
    pasted,
  } = source;
  const { busy } = session;

  return (
    <div className="d-flex flex-column gap-3">
      <ul
        className="nav nav-pills import-sheet__source-switcher"
        role="tablist"
        aria-label="Import source"
      >
        {SOURCE_TABS.map(({ key, label, Icon }) => (
          <li className="nav-item" role="presentation" key={key}>
            <button
              type="button"
              role="tab"
              className={`nav-link d-inline-flex align-items-center gap-2${
                sourceType === key ? " active" : ""
              }`}
              id={`${sourceTabsId}-${key}-tab`}
              aria-controls={`${sourceTabsId}-${key}-panel`}
              aria-selected={sourceType === key}
              tabIndex={sourceType === key ? 0 : -1}
              data-autofocus={sourceType === key ? "" : undefined}
              ref={(node) => {
                sourceTabRefs.current[key] = node;
              }}
              onClick={() => selectSourceType(key)}
              onKeyDown={handleSourceTabKeyDown}
            >
              <Icon aria-hidden="true" />
              {label}
            </button>
          </li>
        ))}
      </ul>
      <div
        role="tabpanel"
        id={`${sourceTabsId}-${sourceType}-panel`}
        aria-labelledby={`${sourceTabsId}-${sourceType}-tab`}
        className="d-flex flex-column gap-3"
      >
        {sourceType === "file" ? (
          <FormField
            label="CSV or XLSX file"
            help="Up to 5 MiB. Formulas in the columns you import are rejected."
          >
            <input
              type="file"
              className="form-control"
              aria-label="CSV or XLSX file"
              accept=".csv,.xlsx,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
              disabled={busy}
              onChange={(changeEvent) =>
                setFile(changeEvent.target.files?.[0] || null)
              }
            />
          </FormField>
        ) : (
          <>
            <FormField label="Rows copied from Google Sheets or Excel">
              <textarea
                className="form-control font-monospace"
                aria-label="Pasted participant rows"
                rows={7}
                value={pastedText}
                disabled={busy}
                onChange={(changeEvent) =>
                  setPastedText(changeEvent.target.value)
                }
                placeholder={
                  "name\temail\tgroup\nAda\tada@example.com\tFaculty; Team 3"
                }
              />
            </FormField>
            <PastePreview table={pasted} />
          </>
        )}
      </div>
    </div>
  );
}
