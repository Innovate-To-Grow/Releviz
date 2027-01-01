import { CopyIcon, SpreadsheetIcon } from "@/components/ui/icons";

export const SOURCE_TABS = [
  { key: "file", label: "Upload a file", Icon: SpreadsheetIcon },
  { key: "paste", label: "Paste from a spreadsheet", Icon: CopyIcon },
];

export const PHASE_DESCRIPTION = {
  source: "Upload a CSV/XLSX file or paste cells from a spreadsheet.",
  mapping:
    "Check which column fills each field. We matched them by their headers.",
  preview: "Review validation issues before changing the event's participants.",
  complete: "The participant import was committed successfully.",
};
