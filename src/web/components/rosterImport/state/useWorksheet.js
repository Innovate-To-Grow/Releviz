import { useId, useState } from "react";
import { summaryCounts } from "@/components/rosterImport/state/summary";

export const INITIAL_DEFAULTS = { group: "", weight: "1", included: true };

// The server sends column indexes as numbers; <select> values are strings.
function mappingFrom(columnMapping) {
  return Object.fromEntries(
    Object.entries(columnMapping || {})
      .filter(([, value]) => value !== null && value !== undefined)
      .filter(([, value]) => value !== "")
      .map(([field, value]) => [field, String(value)]),
  );
}

export function useWorksheet({ source }) {
  const { sourceRows } = source;

  const [record, setRecord] = useState(null);
  const [worksheet, setWorksheet] = useState("");
  const [headerRow, setHeaderRow] = useState("1");
  const [sheetSettingsOpen, setSheetSettingsOpen] = useState(false);
  const [mapping, setMapping] = useState({});
  const [defaults, setDefaults] = useState(INITIAL_DEFAULTS);

  const fieldIds = useId();

  const headers = record?.headers || [];
  const sampleRowNumber = Number(record?.headerRow || 1) + 1;
  const sampleRow =
    record?.sampleRow ?? (sourceRows ? sourceRows[sampleRowNumber - 1] : null);
  const counts = summaryCounts(record?.summary);

  const adoptRecord = (next) => {
    setRecord(next);
    setWorksheet(next?.selectedWorksheet || "");
    setHeaderRow(String(next?.headerRow || 1));
    setMapping(mappingFrom(next?.columnMapping));
  };

  // One column fills one field: picking it elsewhere clears the earlier pick.
  const selectColumn = (field, value) => {
    setMapping((current) => {
      const next = { ...current };
      Object.keys(next).forEach((other) => {
        if (other !== field && value && next[other] === value)
          delete next[other];
      });
      if (value) next[field] = value;
      else delete next[field];
      return next;
    });
  };

  const sampleFor = (field) => {
    const index = mapping[field];
    if (index === undefined || !Array.isArray(sampleRow)) return "—";
    const value = sampleRow[Number(index)];
    return value === undefined || value === null || String(value).trim() === ""
      ? "(empty)"
      : String(value);
  };

  const defaultGroupHelpId = `${fieldIds}-default-group-help`;
  const includedDefaultId = `${fieldIds}-included-default`;
  const showId = `${fieldIds}-show`;
  const mergeModeId = `${fieldIds}-mode-merge`;
  const rebuildModeId = `${fieldIds}-mode-rebuild`;

  const sheetName =
    record?.selectedWorksheet ||
    (record?.worksheets?.length > 1 ? "not chosen yet" : "Pasted data");

  return {
    record,
    setRecord,
    worksheet,
    setWorksheet,
    headerRow,
    setHeaderRow,
    sheetSettingsOpen,
    setSheetSettingsOpen,
    mapping,
    setMapping,
    defaults,
    setDefaults,
    headers,
    sampleRowNumber,
    counts,
    adoptRecord,
    selectColumn,
    sampleFor,
    defaultGroupHelpId,
    includedDefaultId,
    showId,
    mergeModeId,
    rebuildModeId,
    sheetName,
  };
}
