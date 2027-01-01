/**
 * @jest-environment jsdom
 */

import "@/__tests__/components/roster-import/support/api-mocks";

import "@testing-library/jest-dom";

import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { configureRosterImport, createRosterImport } from "@/lib/api/roster";
import {
  resetWizard,
  renderWizard,
  fieldRow,
} from "@/__tests__/components/roster-import/support/wizard";
import { importRecord } from "@/__tests__/components/roster-import/support/records";

beforeEach(resetWizard);

test("loads another worksheet or header row at once and takes the server's new suggestion", async () => {
  const base = importRecord({
    id: "import-2",
    sourceType: "xlsx",
    worksheets: [
      { name: "Notes", rowCount: 1, defaultHeaderRow: 1, headers: ["read me"] },
      {
        name: "People",
        rowCount: 3,
        defaultHeaderRow: 1,
        headers: ["title row"],
      },
    ],
    selectedWorksheet: null,
    headers: [],
    columnMapping: {},
    summary: {},
  });
  const withSheet = {
    ...base,
    selectedWorksheet: "People",
    headers: ["title row"],
    sampleRow: ["Full name", "Email"],
  };
  const withHeader = {
    ...withSheet,
    headerRow: 2,
    headers: ["Full name", "Email"],
    columnMapping: { name: 0, email: 1 },
    sampleRow: ["Ada", "ada@example.com"],
  };
  createRosterImport.mockResolvedValue({ import: base });
  configureRosterImport
    .mockResolvedValueOnce({ import: withSheet })
    .mockResolvedValueOnce({ import: withHeader })
    .mockRejectedValueOnce(
      new Error(
        "headerRow does not identify a non-empty row in the worksheet.",
      ),
    );
  renderWizard();

  const file = new File(["xlsx"], "people.xlsx", {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
  fireEvent.change(screen.getByLabelText("CSV or XLSX file"), {
    target: { files: [file] },
  });
  await userEvent.click(screen.getByRole("button", { name: "Continue" }));
  expect(createRosterImport).toHaveBeenCalledWith("IMPORT1", { file }, "token");

  // Several worksheets: the settings start open and nothing is chosen yet.
  const worksheet = await screen.findByLabelText("Worksheet");
  expect(
    screen.getByText(/Sheet: not chosen yet, headers in row 1/),
  ).toBeInTheDocument();
  await userEvent.click(screen.getByRole("button", { name: "Preview rows" }));
  expect(screen.getByRole("alert")).toHaveTextContent(
    "Choose a worksheet before mapping columns.",
  );

  await userEvent.selectOptions(worksheet, "People");
  await waitFor(() =>
    expect(configureRosterImport).toHaveBeenCalledWith(
      "IMPORT1",
      "import-2",
      { worksheet: "People" },
      "token",
    ),
  );
  expect(
    await screen.findByText(/Sheet: People, headers in row 1/),
  ).toBeInTheDocument();
  expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  expect(
    within(
      screen.getByRole("combobox", { name: "Column for Name" }),
    ).getAllByRole("option"),
  ).toHaveLength(2);

  const headerRow = screen.getByLabelText("Header row");
  fireEvent.change(headerRow, { target: { value: "" } });
  fireEvent.change(headerRow, { target: { value: "1" } });
  expect(configureRosterImport).toHaveBeenCalledTimes(1);
  fireEvent.change(headerRow, { target: { value: "2" } });
  await waitFor(() =>
    expect(configureRosterImport).toHaveBeenLastCalledWith(
      "IMPORT1",
      "import-2",
      { headerRow: 2 },
      "token",
    ),
  );
  expect(
    await screen.findByText(/Sheet: People, headers in row 2/),
  ).toBeInTheDocument();
  expect(
    screen.getByRole("columnheader", { name: "Row 3 shows" }),
  ).toBeInTheDocument();
  expect(screen.getByRole("combobox", { name: "Column for Name" })).toHaveValue(
    "0",
  );
  expect(
    screen.getByRole("combobox", { name: "Column for Email" }),
  ).toHaveValue("1");
  expect(fieldRow("Email *")).toHaveTextContent("ada@example.com");

  // A header row the sheet does not have is reported and changes nothing.
  fireEvent.change(headerRow, { target: { value: "9" } });
  expect(await screen.findByRole("alert")).toHaveTextContent(
    "headerRow does not identify a non-empty row in the worksheet.",
  );
  expect(
    screen.getByText(/Sheet: People, headers in row 2/),
  ).toBeInTheDocument();

  await userEvent.click(screen.getByRole("button", { name: "change" }));
  expect(screen.queryByLabelText("Worksheet")).not.toBeInTheDocument();
});
