import { configureRosterImport } from "@/lib/api/roster";
import { importFrom } from "@/components/rosterImport/state/summary";

export function mappingActions({ session, getToken, event, sheet, preview }) {
  const { setError, setBusy, failWith, setPhase } = session;
  const {
    record,
    adoptRecord,
    setWorksheet,
    setHeaderRow,
    mapping,
    defaults,
    setRecord,
  } = sheet;
  const { setRowsEdited, setShow, loadRows } = preview;

  // Worksheet and header-row changes go to the server at once so it can
  // suggest the mapping for the new headers.
  const applySheetSettings = async (changes) => {
    setError("");
    setBusy(true);
    try {
      const token = await getToken();
      const data = await configureRosterImport(
        event.code,
        record.id,
        changes,
        token,
      );
      adoptRecord(importFrom(data));
    } catch (requestError) {
      failWith(requestError, "Unable to load columns from this header row.");
    } finally {
      setBusy(false);
    }
  };

  const changeWorksheet = (name) => {
    setWorksheet(name);
    if (name) void applySheetSettings({ worksheet: name });
  };

  const changeHeaderRow = (value) => {
    setHeaderRow(value);
    const nextHeaderRow = Number(value);
    if (
      Number.isInteger(nextHeaderRow) &&
      nextHeaderRow >= 1 &&
      nextHeaderRow !== Number(record?.headerRow)
    ) {
      void applySheetSettings({ headerRow: nextHeaderRow });
    }
  };

  const handleConfigure = async () => {
    setError("");
    if (!record?.selectedWorksheet) {
      setError("Choose a worksheet before mapping columns.");
      return;
    }
    if (!mapping.name || !mapping.email) {
      setError("Map both the name and email columns.");
      return;
    }
    const weight = defaults.weight === "" ? NaN : Number(defaults.weight);
    if (!Number.isFinite(weight) || weight < 0 || weight > 1) {
      setError("Enter a weight between 0 and 1.");
      return;
    }
    setBusy(true);
    try {
      const token = await getToken();
      const data = await configureRosterImport(
        event.code,
        record.id,
        {
          columnMapping: mapping,
          defaults: {
            group: defaults.group,
            weight,
            included: defaults.included,
          },
        },
        token,
      );
      const next = importFrom(data);
      setRecord(next);
      setRowsEdited(false);
      setShow("all");
      await loadRows(next, 1, token, "all");
      setPhase("preview");
    } catch (requestError) {
      failWith(requestError, "Unable to validate the column mapping.");
    } finally {
      setBusy(false);
    }
  };

  return { changeWorksheet, changeHeaderRow, handleConfigure };
}
