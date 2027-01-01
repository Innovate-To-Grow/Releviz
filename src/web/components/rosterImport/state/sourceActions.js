import { createRosterImport } from "@/lib/api/roster";
import { INITIAL_DEFAULTS } from "@/components/rosterImport/state/useWorksheet";
import { importFrom } from "@/components/rosterImport/state/summary";

export function sourceActions({
  source,
  sheet,
  preview,
  session,
  getToken,
  event,
}) {
  const {
    setFile,
    setPastedText,
    setSourceRows,
    sourceType,
    file,
    pasted,
    pastedText,
  } = source;
  const {
    setRecord,
    setWorksheet,
    setHeaderRow,
    setSheetSettingsOpen,
    setMapping,
    setDefaults,
    record,
    adoptRecord,
  } = sheet;
  const { setRows, setRowDrafts, setRowsEdited, setPagination, setShow } =
    preview;
  const {
    setMode,
    setConfirmationCode,
    setError,
    setExpired,
    setResult,
    resetCommitKey,
    setPhase,
    setBusy,
    discardPreview,
    failWith,
  } = session;

  const resetToSource = ({ clearSource = false } = {}) => {
    setFile(null);
    if (clearSource) setPastedText("");
    setSourceRows(null);
    setRecord(null);
    setWorksheet("");
    setHeaderRow("1");
    setSheetSettingsOpen(false);
    setMapping({});
    setDefaults(INITIAL_DEFAULTS);
    setRows([]);
    setRowDrafts({});
    setRowsEdited(false);
    setPagination(null);
    setShow("all");
    setMode("merge");
    setConfirmationCode("");
    setError("");
    setExpired(false);
    setResult(null);
    resetCommitKey();
    setPhase("source");
  };

  const handleSource = async () => {
    setError("");
    if (sourceType === "file") {
      if (!file) return setError("Choose a .csv or .xlsx file first.");
      if (!/\.(csv|xlsx)$/i.test(file.name))
        return setError("Only .csv and .xlsx files are supported.");
      if (file.size > 5 * 1024 * 1024)
        return setError("The compressed file must be 5 MiB or smaller.");
    } else if (!pasted.rows.length) {
      return setError("Paste rows copied from Google Sheets or Excel first.");
    }
    setBusy(true);
    try {
      const token = await getToken();
      // One server preview per source: the previous one goes first.
      if (record?.id) await discardPreview(record.id, token);
      const data = await createRosterImport(
        event.code,
        sourceType === "file" ? { file } : { pastedText },
        token,
      );
      const next = importFrom(data);
      adoptRecord(next);
      setSourceRows(sourceType === "paste" ? pasted.rows : null);
      setDefaults({
        group: next?.defaults?.group || "",
        weight: String(next?.defaults?.weight ?? 1),
        included: next?.defaults?.included ?? true,
      });
      setSheetSettingsOpen((next?.worksheets?.length || 0) > 1);
      setRowsEdited(false);
      setExpired(false);
      setPhase("mapping");
    } catch (requestError) {
      failWith(requestError, "Unable to read this import source.");
    } finally {
      setBusy(false);
    }
  };

  return { resetToSource, handleSource };
}
