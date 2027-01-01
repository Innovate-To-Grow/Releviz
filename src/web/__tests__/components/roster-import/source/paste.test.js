/**
 * @jest-environment jsdom
 */

import "@/__tests__/components/roster-import/support/api-mocks";

import "@testing-library/jest-dom";

import { fireEvent, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createRosterImport } from "@/lib/api/roster";
import {
  resetWizard,
  renderWizard,
  fieldRow,
} from "@/__tests__/components/roster-import/support/wizard";
import { importRecord } from "@/__tests__/components/roster-import/support/records";

beforeEach(resetWizard);

test("previews pasted rows, creates the import from the paste, and shows row 2 on the Columns step", async () => {
  const record = importRecord({
    headers: ["name", "email", "group"],
    columnMapping: { name: 0, email: 1, group: 2 },
  });
  let resolveCreate;
  createRosterImport.mockReturnValueOnce(
    new Promise((resolve) => {
      resolveCreate = resolve;
    }),
  );
  renderWizard();
  await userEvent.click(
    screen.getByRole("tab", { name: "Paste from a spreadsheet" }),
  );
  expect(screen.getByText("Paste rows to see a preview.")).toBeInTheDocument();
  expect(
    screen.queryByRole("table", { name: "Pasted preview" }),
  ).not.toBeInTheDocument();

  const lines = [
    "name\temail\tgroup",
    "Ada\tada@example.com\tDesign",
    "Grace\tgrace@example.com",
    "Row 4\tfour@example.com",
    "Row 5\tfive@example.com",
    "Row 6\tsix@example.com",
    "Row 7\tseven@example.com",
    "Row 8\teight@example.com",
  ];
  const text = `${lines.join("\n")}\n`;
  fireEvent.change(screen.getByLabelText("Pasted participant rows"), {
    target: { value: text },
  });
  expect(screen.getByText("Found 8 rows and 3 columns")).toBeInTheDocument();
  const preview = screen.getByRole("table", { name: "Pasted preview" });
  const previewRows = within(preview).getAllByRole("row");
  expect(previewRows).toHaveLength(6);
  expect(previewRows[1]).toHaveTextContent("Adaada@example.comDesign");
  expect(within(previewRows[2]).getAllByRole("cell")).toHaveLength(3);

  await userEvent.click(screen.getByRole("button", { name: "Continue" }));
  expect(screen.getByRole("button", { name: "Reading…" })).toBeDisabled();
  expect(createRosterImport).toHaveBeenCalledWith(
    "IMPORT1",
    { pastedText: text },
    "token",
  );
  resolveCreate({ import: record });

  expect(
    await screen.findByRole("columnheader", { name: "Row 2 shows" }),
  ).toBeInTheDocument();
  expect(
    screen.getByRole("dialog", { name: "Import participants" }),
  ).toHaveAccessibleDescription(
    "Check which column fills each field. We matched them by their headers.",
  );
  expect(
    within(fieldRow("Name *")).getByRole("combobox", {
      name: "Column for Name",
    }),
  ).toHaveValue("0");
  expect(
    within(fieldRow("Email *")).getByRole("combobox", {
      name: "Column for Email",
    }),
  ).toHaveValue("1");
  // Without a server sample, the pasted row after the header fills the column.
  expect(fieldRow("Name *")).toHaveTextContent("Ada");
  expect(fieldRow("Email *")).toHaveTextContent("ada@example.com");
  expect(fieldRow("Email *")).toHaveTextContent(
    "No email: you enter their schedule",
  );
  expect(fieldRow("Group")).toHaveTextContent("Design");
  expect(fieldRow("Group")).toHaveTextContent("No group");
  expect(screen.queryByLabelText("Default group")).not.toBeInTheDocument();
  expect(fieldRow("Phone")).toHaveTextContent("—");
  expect(fieldRow("Phone")).toHaveTextContent("Left blank");
  expect(
    within(fieldRow("Weight")).getByLabelText("Default weight"),
  ).toHaveValue(1);
  expect(
    within(fieldRow("Included")).getByLabelText("Counted in results"),
  ).toBeChecked();

  // One worksheet: the sheet settings stay folded until asked for.
  expect(
    screen.getByText(/Sheet: Pasted data, headers in row 1/),
  ).toBeInTheDocument();
  expect(screen.queryByLabelText("Header row")).not.toBeInTheDocument();
  await userEvent.click(screen.getByRole("button", { name: "change" }));
  expect(screen.getByLabelText("Header row")).toHaveValue(1);
  expect(screen.queryByLabelText("Worksheet")).not.toBeInTheDocument();
});
