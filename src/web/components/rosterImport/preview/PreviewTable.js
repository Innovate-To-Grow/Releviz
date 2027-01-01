import StatusBadge from "@/components/feedback/StatusBadge";
import { rowStatus } from "@/components/rosterImport/preview/rowStatus";
import { EditableCell } from "@/components/rosterImport/preview/EditableCell";

export function PreviewTable({ preview, session, editor }) {
  const { allOnPageSelected, rows, selectedOnPage, selectPage, updateRow } =
    preview;
  const { busy } = session;
  const { rowDraftValue, updateRowDraft, saveRowDraft } = editor;

  return (
    <div className="table-shell">
      <div
        className="table-responsive"
        role="region"
        aria-label="Imported rows awaiting review"
        tabIndex={0}
      >
        <table className="table table-sm align-middle import-sheet__rows">
          <caption className="visually-hidden">
            Imported rows awaiting review
          </caption>
          <thead>
            <tr>
              <th scope="col">
                <input
                  className="form-check-input"
                  type="checkbox"
                  aria-label="Use every row on this page"
                  checked={allOnPageSelected}
                  disabled={busy || rows.length === 0}
                  ref={(node) => {
                    if (node)
                      node.indeterminate =
                        selectedOnPage > 0 && !allOnPageSelected;
                  }}
                  onChange={(changeEvent) =>
                    selectPage(changeEvent.target.checked)
                  }
                />
              </th>
              <th scope="col">Row</th>
              <th scope="col">Name</th>
              <th scope="col">Email</th>
              <th scope="col">Group</th>
              <th scope="col">Phone</th>
              <th scope="col">Weight</th>
              <th scope="col">Count</th>
              <th scope="col">Status</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => {
              const status = rowStatus(row, rows);

              const draftProps = {
                row,
                busy,
                rowDraftValue,
                updateRowDraft,
                saveRowDraft,
              };

              return (
                <tr
                  key={row.id}
                  className={status.dimmed ? "opacity-50" : undefined}
                >
                  <td>
                    <input
                      className="form-check-input"
                      aria-label={`Select row ${row.rowNumber}`}
                      type="checkbox"
                      checked={Boolean(row.selected)}
                      disabled={busy}
                      onChange={(changeEvent) =>
                        updateRow(row, {
                          selected: changeEvent.target.checked,
                        })
                      }
                    />
                  </td>
                  <td className="tabular-nums">{row.rowNumber}</td>

                  <EditableCell {...draftProps} label="Name" field="name" />
                  <EditableCell {...draftProps} label="Email" field="email">
                    {row.organizerManaged && (
                      <small className="d-block text-secondary mt-1">
                        No email: you enter their schedule
                      </small>
                    )}
                  </EditableCell>
                  <EditableCell {...draftProps} label="Group" field="group" />
                  <EditableCell
                    {...draftProps}
                    label="Phone"
                    field="phone"
                    type="tel"
                    maxLength={32}
                  />
                  <EditableCell
                    {...draftProps}
                    label="Weight"
                    field="weight"
                    type="number"
                    min="0"
                    max="1"
                    step="0.05"
                  />

                  <td>
                    <input
                      className="form-check-input"
                      aria-label={`Included for row ${row.rowNumber}`}
                      type="checkbox"
                      checked={Boolean(row.included)}
                      disabled={busy}
                      onChange={(changeEvent) =>
                        updateRow(row, {
                          included: changeEvent.target.checked,
                        })
                      }
                    />
                  </td>
                  <td>
                    <StatusBadge
                      status={status.tone}
                      className="import-sheet__status"
                    >
                      {status.text}
                    </StatusBadge>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
