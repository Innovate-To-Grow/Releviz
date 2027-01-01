/**
 * @jest-environment jsdom
 */

import "@/__tests__/components/roster-import/support/api-mocks";

import "@testing-library/jest-dom";

import { fireEvent, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import {
  cancelRosterImport,
  configureRosterImport,
  createRosterImport,
  fetchRosterImportRows,
} from "@/lib/api/roster";
import {
  resetWizard,
  renderWizard,
  reachReview,
  PASTE,
} from "@/__tests__/components/roster-import/support/wizard";
import {
  importRecord,
  rowsResponse,
  importRow,
} from "@/__tests__/components/roster-import/support/records";

beforeEach(resetWizard);

test("cancels the previous preview when continuing from Source again and warns before re-previewing edited rows", async () => {
  const first = importRecord({ id: "import-a" });
  const second = importRecord({ id: "import-b" });
  createRosterImport
    .mockResolvedValueOnce({ import: first })
    .mockResolvedValueOnce({ import: second });
  configureRosterImport.mockResolvedValue({ import: first });
  fetchRosterImportRows.mockResolvedValue(rowsResponse(first, [importRow()]));
  cancelRosterImport
    .mockRejectedValueOnce(new Error("cancel failed"))
    .mockResolvedValue({ status: "canceled" });
  renderWizard();
  await reachReview();

  const name = screen.getByLabelText("Name for row 2");
  fireEvent.change(name, { target: { value: "Ada Lovelace" } });
  fireEvent.blur(name);
  await waitFor(() =>
    expect(configureRosterImport).toHaveBeenLastCalledWith(
      "IMPORT1",
      "import-a",
      { rowUpdates: [{ id: "row-1", name: "Ada Lovelace" }] },
      "token",
    ),
  );
  await waitFor(() =>
    expect(screen.getByRole("button", { name: "Back" })).toBeEnabled(),
  );
  await userEvent.click(screen.getByRole("button", { name: "Back" }));

  // The mapping is kept, and the warning explains what a new preview does.
  expect(screen.getByRole("combobox", { name: "Column for Name" })).toHaveValue(
    "0",
  );
  expect(screen.getByRole("note")).toHaveTextContent(
    "Previewing again resets edits made on the Review step.",
  );

  await userEvent.click(screen.getByRole("button", { name: "Back" }));
  expect(screen.getByLabelText("Pasted participant rows")).toHaveValue(PASTE);
  await userEvent.click(screen.getByRole("button", { name: "Continue" }));
  expect(await screen.findByRole("alert")).toHaveTextContent("cancel failed");
  expect(createRosterImport).toHaveBeenCalledTimes(1);

  await userEvent.click(screen.getByRole("button", { name: "Continue" }));
  await waitFor(() =>
    expect(cancelRosterImport).toHaveBeenLastCalledWith(
      "IMPORT1",
      "import-a",
      "token",
    ),
  );
  expect(
    await screen.findByText(/Sheet: Pasted data, headers in row 1/),
  ).toBeInTheDocument();
  expect(createRosterImport).toHaveBeenCalledTimes(2);
  expect(screen.queryByRole("note")).not.toBeInTheDocument();
});
