export const event = { code: "IMPORT1" };

export const getToken = jest.fn();

export function importRecord(overrides = {}) {
  return {
    id: "import-1",
    status: "preview",
    sourceType: "paste",
    worksheets: [
      {
        name: "Pasted data",
        rowCount: 1,
        defaultHeaderRow: 1,
        headers: ["name", "email"],
      },
    ],
    selectedWorksheet: "Pasted data",
    headerRow: 1,
    headers: ["name", "email"],
    columnMapping: { name: 0, email: 1 },
    defaults: { group: "", weight: 1, included: true },
    summary: {
      total: 1,
      selected: 1,
      valid: 1,
      invalid: 0,
      conflicts: 0,
      ready: 1,
      needsFix: 0,
      mergedDuplicates: 0,
      skipped: 0,
    },
    sampleRow: null,
    ...overrides,
  };
}

export function importRow(overrides = {}) {
  return {
    id: "row-1",
    rowNumber: 2,
    name: "Ada",
    email: "ada@example.com",
    group: "",
    phone: "",
    weight: 1,
    included: true,
    selected: true,
    valid: true,
    duplicate: "unique",
    errors: [],
    organizerManaged: false,
    ...overrides,
  };
}

export function rowsResponse(record, rows, pagination) {
  return {
    import: record,
    rows,
    pagination: pagination || {
      page: 1,
      pageSize: 50,
      total: rows.length,
      pages: 1,
    },
  };
}

export function httpError(message, status, extra = {}) {
  return Object.assign(new Error(message), { status, ...extra });
}
