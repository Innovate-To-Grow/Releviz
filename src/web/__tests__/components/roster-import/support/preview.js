import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import {
  configureRosterImport,
  createRosterImport,
  fetchRosterImportRows,
} from "@/lib/api/roster";
import {
  importRecord,
  importRow,
  rowsResponse,
} from "@/__tests__/components/roster-import/support/records";

export function mockMixedPreview() {
  const record = importRecord({
    id: "import-3",
    summary: {
      total: 5,
      selected: 3,
      valid: 2,
      invalid: 1,
      conflicts: 0,
      ready: 2,
      needsFix: 1,
      mergedDuplicates: 1,
      skipped: 1,
    },
  });
  const rows = [
    importRow({ id: "row-1", rowNumber: 2, group: "Design" }),
    importRow({
      id: "row-2",
      rowNumber: 3,
      name: "Grace",
      email: "grace",
      valid: false,
      errors: ["Email is invalid.", "Second problem."],
    }),
    importRow({
      id: "row-3",
      rowNumber: 4,
      name: "Skip Me",
      email: "skip@example.com",
      selected: false,
    }),
    importRow({
      id: "row-4",
      rowNumber: 5,
      name: "Guest",
      email: "",
      organizerManaged: true,
    }),
    importRow({
      id: "row-5",
      rowNumber: 6,
      name: "Ada",
      email: "ADA@example.com",
      selected: false,
      duplicate: "identical",
    }),
  ];
  createRosterImport.mockResolvedValue({ import: record });
  configureRosterImport.mockResolvedValue({ import: record });
  fetchRosterImportRows.mockResolvedValue(
    rowsResponse(record, rows, { page: 1, pageSize: 50, total: 60, pages: 2 }),
  );

  return rows;
}

export async function checkPreviewFilters() {
  // Show asks the API for a subset and filters the page here as well, so an
  // API that ignores `show` still narrows the list.
  await userEvent.selectOptions(screen.getByLabelText("Show"), "needs_fix");
  await waitFor(() =>
    expect(fetchRosterImportRows).toHaveBeenLastCalledWith(
      "IMPORT1",
      "import-3",
      { page: 1, pageSize: 50, show: "needs_fix" },
      "token",
    ),
  );
  await waitFor(() =>
    expect(screen.queryByLabelText("Name for row 2")).not.toBeInTheDocument(),
  );
  expect(screen.getByLabelText("Name for row 3")).toBeInTheDocument();
  await waitFor(() => expect(screen.getByLabelText("Show")).toBeEnabled());
  await userEvent.selectOptions(screen.getByLabelText("Show"), "skipped");
  await waitFor(() =>
    expect(screen.getByLabelText("Name for row 4")).toBeInTheDocument(),
  );
  expect(screen.queryByLabelText("Name for row 3")).not.toBeInTheDocument();
  expect(screen.getByLabelText("Name for row 6")).toBeInTheDocument();
  await waitFor(() => expect(screen.getByLabelText("Show")).toBeEnabled());
  await userEvent.selectOptions(screen.getByLabelText("Show"), "all");
  await waitFor(() =>
    expect(fetchRosterImportRows).toHaveBeenLastCalledWith(
      "IMPORT1",
      "import-3",
      { page: 1, pageSize: 50, show: undefined },
      "token",
    ),
  );
  await screen.findByLabelText("Name for row 2");

  await waitFor(() =>
    expect(screen.getByRole("button", { name: "Next" })).toBeEnabled(),
  );
  await userEvent.click(screen.getByRole("button", { name: "Next" }));
  await waitFor(() =>
    expect(fetchRosterImportRows).toHaveBeenLastCalledWith(
      "IMPORT1",
      "import-3",
      { page: 2, pageSize: 50, show: undefined },
      "token",
    ),
  );
}
