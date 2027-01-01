/**
 * @jest-environment jsdom
 */

import "@/__tests__/components/roster-import/support/api-mocks";

import "@testing-library/jest-dom";

import { fireEvent, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import {
  configureRosterImport,
  createRosterImport,
  fetchRosterImportRows,
} from "@/lib/api/roster";
import {
  resetWizard,
  renderWizard,
  pasteAndContinue,
} from "@/__tests__/components/roster-import/support/wizard";
import {
  importRecord,
  rowsResponse,
  importRow,
} from "@/__tests__/components/roster-import/support/records";

beforeEach(resetWizard);

test("saves email and phone edits, pages back, and reports a failed preview or Show reload", async () => {
  const record = importRecord({
    id: "import-12",
    headers: ["name", "email", "phone"],
    columnMapping: { name: 0, email: 1, phone: 2 },
  });
  createRosterImport.mockResolvedValue({ import: record });
  configureRosterImport
    .mockRejectedValueOnce(new Error("mapping failed"))
    .mockResolvedValue({ import: record });
  const page2 = rowsResponse(
    record,
    [
      importRow({
        id: "row-9",
        rowNumber: 52,
        name: "Grace",
        email: "grace@example.com",
        phone: "+1 555 0100",
      }),
    ],
    { page: 2, pageSize: 50, total: 51, pages: 2 },
  );
  fetchRosterImportRows
    .mockResolvedValueOnce(page2)
    .mockResolvedValueOnce(page2)
    .mockResolvedValueOnce(page2)
    .mockRejectedValueOnce(new Error("show failed"))
    .mockResolvedValueOnce(page2);
  renderWizard();
  await pasteAndContinue("name\temail\tphone\nAda\tada@example.com\t");
  await userEvent.click(
    await screen.findByRole("button", { name: "Preview rows" }),
  );
  expect(await screen.findByRole("alert")).toHaveTextContent("mapping failed");
  await userEvent.click(screen.getByRole("button", { name: "Preview rows" }));
  await screen.findByRole("region", { name: "Imported rows awaiting review" });

  const email = screen.getByLabelText("Email for row 52");
  fireEvent.change(email, { target: { value: "grace@releviz.test" } });
  fireEvent.blur(email);
  await waitFor(() =>
    expect(configureRosterImport).toHaveBeenLastCalledWith(
      "IMPORT1",
      "import-12",
      { rowUpdates: [{ id: "row-9", email: "grace@releviz.test" }] },
      "token",
    ),
  );
  await waitFor(() => expect(email).toBeEnabled());
  const phone = screen.getByLabelText("Phone for row 52");
  expect(phone).toHaveValue("+1 555 0100");
  // An unchanged phone is not sent.
  fireEvent.change(phone, { target: { value: "+1 555 0100" } });
  fireEvent.blur(phone);
  expect(configureRosterImport).toHaveBeenCalledTimes(3);
  fireEvent.change(phone, { target: { value: "555 010 3000" } });
  fireEvent.blur(phone);
  await waitFor(() =>
    expect(configureRosterImport).toHaveBeenLastCalledWith(
      "IMPORT1",
      "import-12",
      { rowUpdates: [{ id: "row-9", phone: "555 010 3000" }] },
      "token",
    ),
  );
  await waitFor(() => expect(phone).toBeEnabled());

  // A Show reload that fails is reported; the rows stay as they were.
  await userEvent.selectOptions(screen.getByLabelText("Show"), "skipped");
  expect(await screen.findByRole("alert")).toHaveTextContent("show failed");
  await waitFor(() => expect(screen.getByLabelText("Show")).toBeEnabled());
  expect(screen.getByLabelText("Phone for row 52")).toBeInTheDocument();

  expect(screen.getByRole("button", { name: "Next" })).toBeDisabled();
  await userEvent.click(screen.getByRole("button", { name: "Previous" }));
  await waitFor(() =>
    expect(fetchRosterImportRows).toHaveBeenLastCalledWith(
      "IMPORT1",
      "import-12",
      { page: 1, pageSize: 50, show: "skipped" },
      "token",
    ),
  );
});
