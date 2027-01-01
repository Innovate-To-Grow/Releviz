import Alert from "@/components/feedback/Alert";
import FormField from "@/components/ui/FormField";

export function WorksheetSettings({ sheet, session, mappingStep, preview }) {
  const {
    sheetName,
    record,
    sheetSettingsOpen,
    setSheetSettingsOpen,
    worksheet,
    headerRow,
  } = sheet;
  const { busy } = session;
  const { changeWorksheet, changeHeaderRow } = mappingStep;
  const { rowsEdited } = preview;

  return (
    <>
      {" "}
      <p className="import-sheet__sheet-line mb-0">
        Sheet: {sheetName}, headers in row {record.headerRow} ·{" "}
        <button
          type="button"
          className="btn btn-link btn-sm p-0 align-baseline"
          aria-expanded={sheetSettingsOpen}
          onClick={() => setSheetSettingsOpen((open) => !open)}
        >
          change
        </button>
      </p>
      {sheetSettingsOpen && (
        <fieldset className="import-sheet__sheet-settings">
          <legend className="visually-hidden">Sheet settings</legend>
          <div className="row g-3 align-items-end">
            {record.worksheets?.length > 1 && (
              <div className="col-12 col-md-6">
                <FormField label="Worksheet">
                  <select
                    className="form-select"
                    value={worksheet}
                    disabled={busy}
                    onChange={(changeEvent) =>
                      changeWorksheet(changeEvent.target.value)
                    }
                  >
                    <option value="">Choose a worksheet</option>
                    {record.worksheets.map((sheet) => (
                      <option key={sheet.name} value={sheet.name}>
                        {sheet.name} ({sheet.rowCount} rows)
                      </option>
                    ))}
                  </select>
                </FormField>
              </div>
            )}
            <div className="col-12 col-sm-6 col-md-3">
              <FormField label="Header row">
                <input
                  type="number"
                  className="form-control"
                  min="1"
                  value={headerRow}
                  disabled={busy}
                  onChange={(changeEvent) =>
                    changeHeaderRow(changeEvent.target.value)
                  }
                />
              </FormField>
            </div>
          </div>
        </fieldset>
      )}
      {rowsEdited && (
        <Alert variant="warning" role="note" className="mt-1">
          Previewing again resets edits made on the Review step.
        </Alert>
      )}
    </>
  );
}
