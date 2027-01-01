/**
 * @jest-environment jsdom
 */

import "@/__tests__/components/roster-import/support/api-mocks";

import "@testing-library/jest-dom";

import { screen } from "@testing-library/react";
import {
  configureRosterImport,
  createRosterImport,
  fetchRosterImportRows,
} from "@/lib/api/roster";
import {
  resetWizard,
  renderWizard,
  reachReview,
  reviewRow,
} from "@/__tests__/components/roster-import/support/wizard";
import {
  importRecord,
  rowsResponse,
  importRow,
} from "@/__tests__/components/roster-import/support/records";

beforeEach(resetWizard);

test("needs at least one ready row before anything can be imported", async () => {
  const record = importRecord({
    id: "import-8",
    summary: {
      total: 1,
      selected: 0,
      valid: 0,
      invalid: 0,
      conflicts: 0,
      ready: 0,
      needsFix: 0,
      mergedDuplicates: 0,
      skipped: 1,
    },
  });
  createRosterImport.mockResolvedValue({ import: record });
  configureRosterImport.mockResolvedValue({ import: record });
  fetchRosterImportRows.mockResolvedValue(
    rowsResponse(record, [importRow({ selected: false })]),
  );
  renderWizard();
  await reachReview();
  expect(
    screen.getByText(
      "0 ready · 0 need fixing · 0 duplicates merged · 1 skipped",
    ),
  ).toBeInTheDocument();
  expect(
    screen.getByRole("button", { name: "Import 0 people" }),
  ).toBeDisabled();
  expect(screen.getByText("Select at least one row.")).toBeInTheDocument();
  const useAll = screen.getByLabelText("Use every row on this page");
  expect(useAll).not.toBeChecked();
  expect(useAll.indeterminate).toBe(false);
});

test("falls back to the older summary keys when the API sends only those", async () => {
  const record = importRecord({
    id: "import-9",
    summary: { total: 4, selected: 3, valid: 2, invalid: 1, conflicts: 1 },
  });
  createRosterImport.mockResolvedValue({ import: record });
  configureRosterImport.mockResolvedValue({ import: record });
  fetchRosterImportRows.mockResolvedValue(
    rowsResponse(record, [
      importRow({
        id: "row-1",
        rowNumber: 2,
        selected: false,
        duplicate: "identical",
      }),
    ]),
  );
  renderWizard();
  await reachReview();
  expect(
    screen.getByText(
      "2 ready · 1 needs fixing · 0 duplicates merged · 1 skipped",
    ),
  ).toBeInTheDocument();
  // A merged copy whose survivor is on another page still reads as merged.
  expect(reviewRow(2)).toHaveTextContent("Merged into an identical row");
});
