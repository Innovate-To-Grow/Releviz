export function rowEditor({ preview }) {
  const { rowDrafts, setRowDrafts, updateRow } = preview;

  const rowDraftValue = (row, field, serverValue) =>
    Object.hasOwn(rowDrafts[row.id] || {}, field)
      ? rowDrafts[row.id][field]
      : serverValue;

  const updateRowDraft = (rowId, field, value) => {
    setRowDrafts((current) => ({
      ...current,
      [rowId]: { ...current[rowId], [field]: value },
    }));
  };

  const clearRowDraft = (rowId, field, expectedValue) => {
    setRowDrafts((current) => {
      const currentRow = current[rowId];
      if (!currentRow || String(currentRow[field]) !== String(expectedValue))
        return current;
      const nextRow = { ...currentRow };
      delete nextRow[field];
      const next = { ...current };
      if (Object.keys(nextRow).length) next[rowId] = nextRow;
      else delete next[rowId];
      return next;
    });
  };

  const saveRowDraft = async (row, field, value, serverValue) => {
    if (String(value) !== String(serverValue)) {
      await updateRow(row, { [field]: value });
    }
    clearRowDraft(row.id, field, value);
  };

  return { rowDraftValue, updateRowDraft, saveRowDraft };
}
